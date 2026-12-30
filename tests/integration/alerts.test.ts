import { AlertStatus, AlertType, Role } from '@prisma/client';
import type TestAgent from 'supertest/lib/agent';
import { createApp } from '../../src/app';
import { disconnectDatabase, prisma } from '../../src/backend/config/database';
import { AuditAction } from '../../src/backend/constants/auditActions';
import { createClientFor } from '../helpers/api';
import { createFreshDairySupplier, createMilkProduct } from '../helpers/catalogue';
import { resetDatabase } from '../helpers/database';
import { daysFromToday } from '../helpers/purchases';
import { stockProduct } from '../helpers/sales';

const app = createApp();
const MILK_LOW_STOCK_LIMIT = 10;

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

function daysAgo(numberOfDays: number): Date {
  const date = new Date();
  date.setDate(date.getDate() - numberOfDays);
  return date;
}

async function createStockedMilk(quantity: number) {
  const product = await createMilkProduct();
  await stockProduct(product, [{ batchNumber: 'A', quantity, expiresOn: daysFromToday(30) }]);
  return product;
}

async function sell(client: TestAgent, productId: string, quantity: number) {
  const response = await client
    .post('/api/sales')
    .send({ items: [{ productId, quantity }], paymentMode: 'CASH' });
  if (response.status !== 201) throw new Error(`Test sale failed: ${JSON.stringify(response.body)}`);
  return response.body;
}

async function onlyBatchId(productId: string): Promise<string> {
  const batch = await prisma.stockBatch.findFirstOrThrow({ where: { productId } });
  return batch.id;
}

async function listAlertTypes(client: TestAgent): Promise<string[]> {
  const response = await client.get('/api/alerts');
  return response.body.map(
    (alert: { type: string; product: { name: string } }) => `${alert.type} ${alert.product.name}`,
  );
}

describe('stock level alerts', () => {
  it('S42: raises a LOW_STOCK alert when a sale brings stock down to the low-stock limit', async () => {
    const product = await createStockedMilk(MILK_LOW_STOCK_LIMIT + 2);
    const { client } = await createClientFor(app, Role.STAFF);

    await sell(client, product.id, 2);

    expect(await listAlertTypes(client)).toEqual(['LOW_STOCK Milk 1L']);
  });

  it('raises OUT_OF_STOCK instead when the sale takes the last unit', async () => {
    const product = await createStockedMilk(3);
    const { client } = await createClientFor(app, Role.STAFF);

    await sell(client, product.id, 3);

    expect(await listAlertTypes(client)).toEqual(['OUT_OF_STOCK Milk 1L']);
  });

  it('S44: resolves the open low-stock alert automatically when a purchase lifts stock above the limit', async () => {
    const product = await createStockedMilk(MILK_LOW_STOCK_LIMIT + 2);
    const { client } = await createClientFor(app, Role.MANAGER);
    await sell(client, product.id, 2);
    const supplier = await createFreshDairySupplier();
    const item = {
      productId: product.id,
      quantity: 50,
      costPrice: 48,
      batchNumber: 'B',
      expiryDate: daysFromToday(30),
    };

    await client.post('/api/purchases').send({ supplierId: supplier.id, items: [item] });

    expect(await listAlertTypes(client)).toEqual([]);
    const alert = await prisma.alert.findFirstOrThrow({ where: { type: AlertType.LOW_STOCK } });
    expect(alert.status).toBe(AlertStatus.RESOLVED);
  });
});

// The alert engine must also react to the other ways stock moves, right away, not only at the
// nightly check. Each test asserts the alert without calling /api/alerts/run-checks.
describe('stock alerts refresh after adjustments, returns and cancellations', () => {
  it('raises OUT_OF_STOCK right after a write-off empties the batch', async () => {
    const product = await createStockedMilk(3);
    const { client } = await createClientFor(app, Role.MANAGER);
    const batchId = await onlyBatchId(product.id);

    await client.post('/api/stock/adjustments').send({ batchId, quantityChange: -3, reason: 'DAMAGED' });

    expect(await listAlertTypes(client)).toEqual(['OUT_OF_STOCK Milk 1L']);
  });

  it('raises LOW_STOCK right after a purchase return drops stock below the limit', async () => {
    const product = await createStockedMilk(MILK_LOW_STOCK_LIMIT + 5);
    const { client } = await createClientFor(app, Role.MANAGER);
    const batchId = await onlyBatchId(product.id);

    await client.post('/api/purchase-returns').send({ batchId, quantity: 6, reason: 'DAMAGED' });

    expect(await listAlertTypes(client)).toEqual(['LOW_STOCK Milk 1L']);
  });

  it('clears the open low-stock alert right after a sale return refills stock', async () => {
    const product = await createStockedMilk(MILK_LOW_STOCK_LIMIT + 2);
    const { client } = await createClientFor(app, Role.MANAGER);
    const bill = await sell(client, product.id, 4);
    expect(await listAlertTypes(client)).toEqual(['LOW_STOCK Milk 1L']);

    await client
      .post(`/api/sales/${bill.id}/returns`)
      .send({ items: [{ saleItemId: bill.items[0].saleItemId, quantity: 4, reason: 'NOT_NEEDED' }] });

    expect(await listAlertTypes(client)).toEqual([]);
  });

  it('clears the open low-stock alert right after a bill is cancelled', async () => {
    const product = await createStockedMilk(MILK_LOW_STOCK_LIMIT + 2);
    const { client } = await createClientFor(app, Role.MANAGER);
    const bill = await sell(client, product.id, 4);
    expect(await listAlertTypes(client)).toEqual(['LOW_STOCK Milk 1L']);

    await client.post(`/api/sales/${bill.id}/cancel`).send({ reason: 'Wrong bill' });

    expect(await listAlertTypes(client)).toEqual([]);
  });
});

describe('POST /api/alerts/run-checks (the daily scheduler job, run on demand)', () => {
  it('S43: creates no duplicate alerts when the checks run twice on the same day', async () => {
    await createStockedMilk(MILK_LOW_STOCK_LIMIT);
    const { client } = await createClientFor(app, Role.MANAGER);
    await client.post('/api/alerts/run-checks');

    const secondRun = await client.post('/api/alerts/run-checks');

    expect(secondRun.status).toBe(200);
    expect(secondRun.body).toMatchObject({ alertsRaised: 0, alertsResolved: 0 });
    expect(await prisma.alert.count()).toBe(1);
  });

  it('S45: raises a NEAR_EXPIRY alert for a batch that expires within 7 days', async () => {
    const product = await createMilkProduct();
    await stockProduct(product, [{ batchNumber: 'SOON', quantity: 20, expiresOn: daysFromToday(3) }]);
    const { client } = await createClientFor(app, Role.MANAGER);

    await client.post('/api/alerts/run-checks');

    const [alert] = (await client.get('/api/alerts')).body;
    expect(alert).toMatchObject({ type: 'NEAR_EXPIRY', batchNumber: 'SOON' });
    expect(alert.message).toContain(`expires on ${daysFromToday(3)}`);
  });

  it('raises an EXPIRED alert and marks the batch EXPIRED once its expiry date has passed', async () => {
    const product = await createMilkProduct();
    await stockProduct(product, [{ batchNumber: 'OLD', quantity: 20, expiresOn: daysFromToday(-1) }]);
    const { client } = await createClientFor(app, Role.MANAGER);

    await client.post('/api/alerts/run-checks');

    expect(await listAlertTypes(client)).toEqual(expect.arrayContaining(['EXPIRED Milk 1L']));
    expect((await prisma.stockBatch.findFirstOrThrow()).status).toBe('EXPIRED');
  });

  it('S46: raises a DEAD_STOCK alert for stock without sales for 30 days, but not for a product with zero stock', async () => {
    const bucket = await createMilkProduct({
      productCode: 'BUCKET',
      name: 'Steel bucket',
      tracksExpiry: false,
    });
    await stockProduct(bucket, [{ batchNumber: 'BK-1', quantity: 12, receivedDate: daysAgo(40) }]);
    await createMilkProduct({ productCode: 'BROOM', name: 'Broom', tracksExpiry: false });
    const { client } = await createClientFor(app, Role.MANAGER);

    await client.post('/api/alerts/run-checks');

    const types = await listAlertTypes(client);
    expect(types).toContain('DEAD_STOCK Steel bucket');
    expect(types).not.toContain('DEAD_STOCK Broom');
  });

  it('rejects Staff with 403', async () => {
    const { client } = await createClientFor(app, Role.STAFF);

    const response = await client.post('/api/alerts/run-checks');

    expect(response.status).toBe(403);
  });
});

describe('PATCH /api/alerts/:id/acknowledge', () => {
  async function raiseLowStockAlert(): Promise<string> {
    await createStockedMilk(MILK_LOW_STOCK_LIMIT);
    const { client } = await createClientFor(app, Role.OWNER);
    await client.post('/api/alerts/run-checks');
    return (await prisma.alert.findFirstOrThrow()).id;
  }

  it('marks the alert as acknowledged, keeps it in the list and writes the audit log', async () => {
    const alertId = await raiseLowStockAlert();
    const { client, user } = await createClientFor(app, Role.MANAGER);

    const response = await client.patch(`/api/alerts/${alertId}/acknowledge`);

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('ACKNOWLEDGED');
    expect((await client.get('/api/alerts')).body).toHaveLength(1);
    const auditLog = await prisma.auditLog.findFirst({ where: { action: AuditAction.ALERT_ACKNOWLEDGED } });
    expect(auditLog?.userId).toBe(user.id);
  });

  it('rejects acknowledging the same alert twice with ALERT_NOT_OPEN', async () => {
    const alertId = await raiseLowStockAlert();
    const { client } = await createClientFor(app, Role.MANAGER);
    await client.patch(`/api/alerts/${alertId}/acknowledge`);

    const response = await client.patch(`/api/alerts/${alertId}/acknowledge`);

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('ALERT_NOT_OPEN');
  });

  it('lets Staff see alerts but not acknowledge them', async () => {
    const alertId = await raiseLowStockAlert();
    const { client } = await createClientFor(app, Role.STAFF);

    const listResponse = await client.get('/api/alerts');
    const acknowledgeResponse = await client.patch(`/api/alerts/${alertId}/acknowledge`);

    expect(listResponse.status).toBe(200);
    expect(acknowledgeResponse.status).toBe(403);
  });

  it('answers 404 for an alert id that does not exist', async () => {
    const { client } = await createClientFor(app, Role.MANAGER);

    const response = await client.patch('/api/alerts/00000000-0000-4000-8000-000000000000/acknowledge');

    expect(response.status).toBe(404);
  });
});
