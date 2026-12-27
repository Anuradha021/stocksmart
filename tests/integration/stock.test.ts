import { randomUUID } from 'crypto';
import { Role } from '@prisma/client';
import { createApp } from '../../src/app';
import { disconnectDatabase, prisma } from '../../src/backend/config/database';
import { AuditAction } from '../../src/backend/constants/auditActions';
import { parseCalendarDay } from '../../src/backend/utils/calendarDay';
import { createClientFor } from '../helpers/api';
import { createMilkProduct } from '../helpers/catalogue';
import { resetDatabase } from '../helpers/database';
import { daysFromToday, purchaseMilk } from '../helpers/purchases';

const app = createApp();

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

function expireBatch(batchId: string) {
  return prisma.stockBatch.update({
    where: { id: batchId },
    data: { expiryDate: parseCalendarDay(daysFromToday(-1)) },
  });
}

describe('GET /api/stock', () => {
  it.each(Object.values(Role))('shows current stock to a %s', async (role) => {
    await createMilkProduct();
    const { client } = await createClientFor(app, role);

    const response = await client.get('/api/stock');

    expect(response.status).toBe(200);
    expect(response.body).toEqual([expect.objectContaining({ productName: 'Milk 1L', totalQuantity: 0 })]);
  });

  it('counts expired stock separately from sellable stock', async () => {
    const { client } = await createClientFor(app, Role.MANAGER);
    const { batchId } = await purchaseMilk(client);
    await expireBatch(batchId);

    const response = await client.get('/api/stock');

    expect(response.body[0]).toMatchObject({ totalQuantity: 50, sellableQuantity: 0, expiredQuantity: 50 });
  });
});

describe('GET /api/stock/:productId/batches', () => {
  it('lists batches in selling order', async () => {
    const { client } = await createClientFor(app, Role.MANAGER);
    const { product, supplier } = await purchaseMilk(client);
    const earlierBatch = {
      productId: product.id,
      quantity: 5,
      costPrice: 48,
      batchNumber: 'B-0',
      expiryDate: daysFromToday(3),
    };
    await client.post('/api/purchases').send({ supplierId: supplier.id, items: [earlierBatch] });

    const response = await client.get(`/api/stock/${product.id}/batches`);

    expect(response.body).toMatchObject([
      { batchNumber: 'B-0', status: 'NEAR_EXPIRY' },
      { batchNumber: 'B-1021', status: 'ACTIVE' },
    ]);
  });

  it('shows an expired batch as EXPIRED before the scheduler has run', async () => {
    const { client } = await createClientFor(app, Role.MANAGER);
    const { product, batchId } = await purchaseMilk(client);
    await expireBatch(batchId);

    const response = await client.get(`/api/stock/${product.id}/batches`);

    expect(response.body[0].status).toBe('EXPIRED');
  });

  it('answers 404 for an unknown product', async () => {
    const { client } = await createClientFor(app, Role.AUDITOR);

    const response = await client.get(`/api/stock/${randomUUID()}/batches`);

    expect(response.status).toBe(404);
  });

  it('refuses Staff, because batches show cost prices', async () => {
    const { client } = await createClientFor(app, Role.STAFF);

    const response = await client.get(`/api/stock/${randomUUID()}/batches`);

    expect(response.status).toBe(403);
  });
});

describe('POST /api/stock/adjustments', () => {
  it('S40: writes off 3 damaged units and writes an audit log', async () => {
    const { user, client } = await createClientFor(app, Role.MANAGER);
    const { batchId } = await purchaseMilk(client);

    const response = await client
      .post('/api/stock/adjustments')
      .send({ batchId, quantityChange: -3, reason: 'DAMAGED', note: 'Leaking packets' });

    expect(response.status).toBe(201);
    const auditEntry = await prisma.auditLog.findFirstOrThrow({
      where: { action: AuditAction.STOCK_ADJUSTED },
    });
    expect(auditEntry).toMatchObject({
      userId: user.id,
      entityId: batchId,
      oldValue: { quantityRemaining: 50 },
      newValue: { quantityRemaining: 47 },
      details: { reason: 'DAMAGED', note: 'Leaking packets' },
    });
  });

  it('S11: writes off stock of a deactivated product, which stays visible', async () => {
    const { client } = await createClientFor(app, Role.MANAGER);
    const { product, batchId } = await purchaseMilk(client);
    await client.patch(`/api/products/${product.id}/deactivate`);

    const response = await client
      .post('/api/stock/adjustments')
      .send({ batchId, quantityChange: -50, reason: 'LOST' });

    expect(response.status).toBe(201);
    const { body: stock } = await client.get('/api/stock');
    expect(stock[0]).toMatchObject({ status: 'INACTIVE', totalQuantity: 0 });
  });

  it('S41: refuses Staff with 403', async () => {
    const { client } = await createClientFor(app, Role.STAFF);

    const response = await client.post('/api/stock/adjustments').send({});

    expect(response.status).toBe(403);
  });

  it('lets a correction add stock after a recount', async () => {
    const { client } = await createClientFor(app, Role.OWNER);
    const { batchId } = await purchaseMilk(client);

    await client.post('/api/stock/adjustments').send({ batchId, quantityChange: 2, reason: 'CORRECTION' });

    const { body: stock } = await client.get('/api/stock');
    expect(stock[0].totalQuantity).toBe(52);
  });

  it.each([
    ['a write-off that adds stock', { quantityChange: 3 }, 422, 'WRITE_OFF_MUST_REDUCE_STOCK'],
    ['more than the batch holds', { quantityChange: -51 }, 422, 'INSUFFICIENT_STOCK'],
    ['a change of zero', { quantityChange: 0 }, 400, 'VALIDATION_ERROR'],
    ['a missing reason', { reason: undefined }, 400, 'VALIDATION_ERROR'],
  ])('rejects %s', async (_description, changes, expectedStatus, expectedCode) => {
    const { client } = await createClientFor(app, Role.MANAGER);
    const { batchId } = await purchaseMilk(client);

    const response = await client
      .post('/api/stock/adjustments')
      .send({ batchId, quantityChange: -3, reason: 'DAMAGED', ...changes });

    expect(response.status).toBe(expectedStatus);
    expect(response.body.error.code).toBe(expectedCode);
  });
});

describe('GET /api/stock/adjustments', () => {
  it('shows an Auditor who adjusted what', async () => {
    const { client: managerClient } = await createClientFor(app, Role.MANAGER);
    const { batchId } = await purchaseMilk(managerClient);
    await managerClient
      .post('/api/stock/adjustments')
      .send({ batchId, quantityChange: -3, reason: 'DAMAGED' });
    const { client: auditorClient } = await createClientFor(app, Role.AUDITOR);

    const response = await auditorClient.get('/api/stock/adjustments');

    expect(response.body.entries).toEqual([
      expect.objectContaining({ productName: 'Milk 1L', quantityChange: -3, adjustedBy: 'manager1' }),
    ]);
  });
});
