import { Role } from '@prisma/client';
import { createApp } from '../../src/app';
import { disconnectDatabase, prisma } from '../../src/backend/config/database';
import { AuditAction } from '../../src/backend/constants/auditActions';
import { parseCalendarDay } from '../../src/backend/utils/calendarDay';
import { createClientFor } from '../helpers/api';
import { resetDatabase } from '../helpers/database';
import { daysFromToday, purchaseMilk } from '../helpers/purchases';

const app = createApp();

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

describe('POST /api/purchase-returns', () => {
  it("S38: takes 10 expired units out of the batch and shows them in the supplier's history", async () => {
    const { client } = await createClientFor(app, Role.MANAGER);
    const { batchId, supplier } = await purchaseMilk(client);
    await prisma.stockBatch.update({
      where: { id: batchId },
      data: { expiryDate: parseCalendarDay(daysFromToday(-1)) },
    });

    const response = await client
      .post('/api/purchase-returns')
      .send({ batchId, quantity: 10, reason: 'EXPIRED' });

    expect(response.status).toBe(201);
    const batch = await prisma.stockBatch.findUniqueOrThrow({ where: { id: batchId } });
    expect(batch.quantityRemaining.toNumber()).toBe(40);
    const { body: history } = await client.get(`/api/suppliers/${supplier.id}/history`);
    expect(history.purchaseReturns).toEqual([expect.objectContaining({ quantity: 10, reason: 'EXPIRED' })]);
  });

  it('writes an audit log', async () => {
    const { user, client } = await createClientFor(app, Role.MANAGER);
    const { batchId } = await purchaseMilk(client);

    await client.post('/api/purchase-returns').send({ batchId, quantity: 10, reason: 'DAMAGED' });

    const auditEntry = await prisma.auditLog.findFirstOrThrow({
      where: { action: AuditAction.PURCHASE_RETURNED },
    });
    expect(auditEntry).toMatchObject({
      userId: user.id,
      oldValue: { quantityRemaining: 50 },
      newValue: { quantityRemaining: 40 },
    });
  });

  it('S39: rejects more than the batch still holds and changes nothing', async () => {
    const { client } = await createClientFor(app, Role.MANAGER);
    const { batchId } = await purchaseMilk(client);

    const response = await client
      .post('/api/purchase-returns')
      .send({ batchId, quantity: 51, reason: 'DAMAGED' });

    expect(response.status).toBe(422);
    expect(response.body.error.details).toEqual({ availableQuantity: 50, requestedQuantity: 51 });
    expect(await prisma.purchaseReturn.count()).toBe(0);
  });

  it('lets only one of two returns of the whole batch succeed at the same moment', async () => {
    const { client } = await createClientFor(app, Role.MANAGER);
    const { batchId } = await purchaseMilk(client);
    const wholeBatch = { batchId, quantity: 50, reason: 'DAMAGED' };

    const responses = await Promise.all([
      client.post('/api/purchase-returns').send(wholeBatch),
      client.post('/api/purchase-returns').send(wholeBatch),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 422]);
  });

  it.each([Role.STAFF, Role.AUDITOR])('refuses a %s with 403', async (role) => {
    const { client } = await createClientFor(app, role);

    const response = await client.post('/api/purchase-returns').send({});

    expect(response.status).toBe(403);
  });
});

describe('GET /api/purchase-returns', () => {
  it('shows the returns to an Auditor', async () => {
    const { client: managerClient } = await createClientFor(app, Role.MANAGER);
    const { batchId } = await purchaseMilk(managerClient);
    await managerClient.post('/api/purchase-returns').send({ batchId, quantity: 10, reason: 'DAMAGED' });
    const { client: auditorClient } = await createClientFor(app, Role.AUDITOR);

    const response = await auditorClient.get('/api/purchase-returns');

    expect(response.body).toMatchObject({ totalEntries: 1, entries: [{ batchId, quantity: 10 }] });
  });
});
