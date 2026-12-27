import { randomUUID } from 'crypto';
import { Role } from '@prisma/client';
import type TestAgent from 'supertest/lib/agent';
import { createApp } from '../../src/app';
import { disconnectDatabase, prisma } from '../../src/backend/config/database';
import { AuditAction } from '../../src/backend/constants/auditActions';
import { parseCalendarDay } from '../../src/backend/utils/calendarDay';
import { createClientFor } from '../helpers/api';
import { createMilkProduct } from '../helpers/catalogue';
import { resetDatabase } from '../helpers/database';
import { daysFromToday } from '../helpers/purchases';
import { getBatchQuantities, stockProduct } from '../helpers/sales';

const app = createApp();

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

// Sells 3 packets of milk (Rs 60 each) from a batch of 20, as Staff.
async function sellThreeMilk(sale: object = {}) {
  const product = await createMilkProduct();
  await stockProduct(product, [{ batchNumber: 'A', quantity: 20, expiresOn: daysFromToday(30) }]);
  const staff = await createClientFor(app, Role.STAFF);
  const { body: bill } = await staff.client
    .post('/api/sales')
    .send({ items: [{ productId: product.id, quantity: 3 }], paymentMode: 'CASH', ...sale });
  return { product, bill, staffClient: staff.client, saleItemId: bill.items[0].saleItemId as string };
}

function returnItems(client: TestAgent, saleId: string, items: object[]) {
  return client.post(`/api/sales/${saleId}/returns`).send({ items });
}

describe('POST /api/sales/:id/returns', () => {
  it('S33: puts a sellable item back into its original batch and refunds it', async () => {
    const { product, bill, staffClient, saleItemId } = await sellThreeMilk();

    const response = await returnItems(staffClient, bill.id, [
      { saleItemId, quantity: 1, reason: 'NOT_NEEDED' },
    ]);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      refundAmount: 60,
      items: [{ outcome: 'RESTOCKED', batchNumber: 'A' }],
    });
    expect(await getBatchQuantities(product.id)).toEqual({ A: 18 });
  });

  it('S34: writes off an item whose batch has expired and keeps it out of stock', async () => {
    const { product, bill, staffClient, saleItemId } = await sellThreeMilk();
    await prisma.stockBatch.updateMany({ data: { expiryDate: parseCalendarDay(daysFromToday(-1)) } });

    const response = await returnItems(staffClient, bill.id, [
      { saleItemId, quantity: 1, reason: 'NOT_NEEDED' },
    ]);

    expect(response.body.items[0].outcome).toBe('WRITTEN_OFF');
    expect(await getBatchQuantities(product.id)).toEqual({ A: 17 });
  });

  it('S35: rejects more than was sold minus earlier returns', async () => {
    const { bill, staffClient, saleItemId } = await sellThreeMilk();
    await returnItems(staffClient, bill.id, [{ saleItemId, quantity: 2, reason: 'NOT_NEEDED' }]);

    const response = await returnItems(staffClient, bill.id, [
      { saleItemId, quantity: 2, reason: 'NOT_NEEDED' },
    ]);

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('RETURN_QUANTITY_TOO_LARGE');
  });

  it('S36: refuses Staff a return on an older bill, but a Manager can approve it', async () => {
    const { bill, staffClient, saleItemId } = await sellThreeMilk();
    await prisma.sale.update({ where: { id: bill.id }, data: { saleDate: new Date('2026-01-01T10:00:00') } });
    const { client: managerClient } = await createClientFor(app, Role.MANAGER);
    const item = { saleItemId, quantity: 1, reason: 'NOT_NEEDED' };

    const staffResponse = await returnItems(staffClient, bill.id, [item]);
    const managerResponse = await returnItems(managerClient, bill.id, [item]);

    expect([staffResponse.status, managerResponse.status]).toEqual([403, 201]);
    const auditEntry = await prisma.auditLog.findFirstOrThrow({
      where: { action: AuditAction.SALE_RETURNED },
    });
    expect(auditEntry.details).toEqual({ afterReturnWindow: true });
  });

  it('S37: refunds the price and discount on the bill, not the current price', async () => {
    const { product, bill, staffClient, saleItemId } = await sellThreeMilk({
      discount: { type: 'PERCENT', value: 5 },
    });
    const { client: managerClient } = await createClientFor(app, Role.MANAGER);
    await managerClient.put(`/api/products/${product.id}`).send({ sellingPrice: 80 });

    const response = await returnItems(staffClient, bill.id, [
      { saleItemId, quantity: 1, reason: 'NOT_NEEDED' },
    ]);

    expect(response.body.refundAmount).toBe(57);
  });

  it('marks the bill PARTIALLY_RETURNED and then RETURNED', async () => {
    const { bill, staffClient, saleItemId } = await sellThreeMilk();

    await returnItems(staffClient, bill.id, [{ saleItemId, quantity: 1, reason: 'NOT_NEEDED' }]);
    const { body: afterFirstReturn } = await staffClient.get(`/api/sales/${bill.id}`);
    await returnItems(staffClient, bill.id, [{ saleItemId, quantity: 2, reason: 'WRONG_ITEM' }]);
    const { body: afterSecondReturn } = await staffClient.get(`/api/sales/${bill.id}`);

    expect([afterFirstReturn.status, afterSecondReturn.status]).toEqual(['PARTIALLY_RETURNED', 'RETURNED']);
    expect(afterSecondReturn.items[0].returnedQty).toBe(3);
  });

  it('accepts only one of two returns of the last units made at the same moment', async () => {
    const { bill, staffClient, saleItemId } = await sellThreeMilk();
    const wholeLine = [{ saleItemId, quantity: 3, reason: 'NOT_NEEDED' }];

    const responses = await Promise.all([
      returnItems(staffClient, bill.id, wholeLine),
      returnItems(staffClient, bill.id, wholeLine),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 422]);
  });

  it('refuses an Auditor with 403', async () => {
    const { client } = await createClientFor(app, Role.AUDITOR);

    const response = await returnItems(client, randomUUID(), []);

    expect(response.status).toBe(403);
  });

  it('rejects an unknown reason with 400', async () => {
    const { bill, staffClient, saleItemId } = await sellThreeMilk();

    const response = await returnItems(staffClient, bill.id, [{ saleItemId, quantity: 1, reason: 'BORED' }]);

    expect(response.status).toBe(400);
  });
});

describe('GET /api/sales/:id/returns', () => {
  it('lists the returns of a bill for an Auditor', async () => {
    const { bill, staffClient, saleItemId } = await sellThreeMilk();
    await returnItems(staffClient, bill.id, [{ saleItemId, quantity: 1, reason: 'NOT_NEEDED' }]);
    const { client: auditorClient } = await createClientFor(app, Role.AUDITOR);

    const response = await auditorClient.get(`/api/sales/${bill.id}/returns`);

    expect(response.body).toEqual([
      expect.objectContaining({ billNumber: bill.billNumber, refundAmount: 60 }),
    ]);
  });

  it('answers 404 for an unknown bill', async () => {
    const { client } = await createClientFor(app, Role.AUDITOR);

    const response = await client.get(`/api/sales/${randomUUID()}/returns`);

    expect(response.status).toBe(404);
  });
});

describe('POST /api/sales/:id/cancel', () => {
  it('S30: puts the stock back, marks the bill CANCELLED and keeps it', async () => {
    const { product, bill } = await sellThreeMilk();
    const { client: managerClient } = await createClientFor(app, Role.MANAGER);

    const response = await managerClient
      .post(`/api/sales/${bill.id}/cancel`)
      .send({ reason: 'Wrong customer' });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: 'CANCELLED',
      cancellation: { by: 'manager1', reason: 'Wrong customer' },
    });
    expect(await getBatchQuantities(product.id)).toEqual({ A: 20 });
    const { body: sales } = await managerClient.get('/api/sales');
    expect(sales.totalEntries).toBe(1);
  });

  it('S31: refuses Staff with 403', async () => {
    const { bill, staffClient } = await sellThreeMilk();

    const response = await staffClient.post(`/api/sales/${bill.id}/cancel`).send({ reason: 'Oops' });

    expect(response.status).toBe(403);
  });

  it('refuses to cancel a bill that already has a return', async () => {
    const { bill, staffClient, saleItemId } = await sellThreeMilk();
    await returnItems(staffClient, bill.id, [{ saleItemId, quantity: 1, reason: 'NOT_NEEDED' }]);
    const { client: ownerClient } = await createClientFor(app, Role.OWNER);

    const response = await ownerClient.post(`/api/sales/${bill.id}/cancel`).send({ reason: 'Oops' });

    expect(response.body.error.code).toBe('SALE_NOT_CANCELLABLE');
  });

  it('cancels a bill only once, even when asked twice at the same moment', async () => {
    const { product, bill } = await sellThreeMilk();
    const { client: ownerClient } = await createClientFor(app, Role.OWNER);
    const cancel = () => ownerClient.post(`/api/sales/${bill.id}/cancel`).send({ reason: 'Oops' });

    const responses = await Promise.all([cancel(), cancel()]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 422]);
    expect(await getBatchQuantities(product.id)).toEqual({ A: 20 });
  });

  it('requires a reason', async () => {
    const { bill } = await sellThreeMilk();
    const { client: ownerClient } = await createClientFor(app, Role.OWNER);

    const response = await ownerClient.post(`/api/sales/${bill.id}/cancel`).send({});

    expect(response.status).toBe(400);
  });
});
