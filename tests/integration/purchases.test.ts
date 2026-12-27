import { randomUUID } from 'crypto';
import { Role } from '@prisma/client';
import { createApp } from '../../src/app';
import { disconnectDatabase, prisma } from '../../src/backend/config/database';
import { AuditAction } from '../../src/backend/constants/auditActions';
import { addMinutes } from '../../src/backend/utils/clock';
import { createClientFor } from '../helpers/api';
import { createMilkProduct } from '../helpers/catalogue';
import { resetDatabase } from '../helpers/database';
import { buildMilkPurchase, daysFromToday } from '../helpers/purchases';

const app = createApp();

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

describe('POST /api/purchases', () => {
  it('S14: creates a batch, adds 50 to the stock and writes an audit log', async () => {
    const { purchase, product } = await buildMilkPurchase();
    const { user, client } = await createClientFor(app, Role.MANAGER);

    const response = await client.post('/api/purchases').send(purchase);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ totalCost: 2400, createdBy: 'manager1' });
    const { body: stock } = await client.get('/api/stock');
    expect(stock).toEqual([expect.objectContaining({ productId: product.id, totalQuantity: 50 })]);
    const auditEntry = await prisma.auditLog.findFirstOrThrow({
      where: { action: AuditAction.PURCHASE_RECORDED },
    });
    expect(auditEntry).toMatchObject({ userId: user.id, entityId: response.body.id });
  });

  it('S9: accepts a bucket without an expiry date', async () => {
    const { purchase, milkItem } = await buildMilkPurchase();
    const bucket = await createMilkProduct({ productCode: 'BUCKET', name: 'Bucket', tracksExpiry: false });
    const { client } = await createClientFor(app, Role.MANAGER);
    const bucketItem = { ...milkItem, productId: bucket.id, expiryDate: undefined };

    const response = await client.post('/api/purchases').send({ ...purchase, items: [bucketItem] });

    expect(response.status).toBe(201);
    expect(response.body.items[0].expiryDate).toBeNull();
  });

  it.each([
    ['S10: a missing expiry date', { expiryDate: undefined }, 422, 'EXPIRY_DATE_REQUIRED'],
    ['S13: an expiry date in the past', { expiryDate: daysFromToday(-1) }, 422, 'EXPIRY_DATE_NOT_IN_FUTURE'],
    ['S16: a zero quantity', { quantity: 0 }, 400, 'VALIDATION_ERROR'],
    ['S16: a negative cost price', { costPrice: -48 }, 400, 'VALIDATION_ERROR'],
    ['an unknown product', { productId: randomUUID() }, 404, 'NOT_FOUND'],
  ])('rejects %s', async (_description, itemChanges, expectedStatus, expectedCode) => {
    const { purchase, milkItem } = await buildMilkPurchase();
    const { client } = await createClientFor(app, Role.MANAGER);

    const response = await client
      .post('/api/purchases')
      .send({ ...purchase, items: [{ ...milkItem, ...itemChanges }] });

    expect(response.status).toBe(expectedStatus);
    expect(response.body.error.code).toBe(expectedCode);
  });

  it('S16: rejects an inactive supplier', async () => {
    const { purchase, supplier } = await buildMilkPurchase();
    await prisma.supplier.update({ where: { id: supplier.id }, data: { isActive: false } });
    const { client } = await createClientFor(app, Role.MANAGER);

    const response = await client.post('/api/purchases').send(purchase);

    expect(response.body.error.code).toBe('SUPPLIER_INACTIVE');
  });

  it('S17: adds no stock at all when the second of three items is invalid', async () => {
    const { purchase, milkItem } = await buildMilkPurchase();
    const { client } = await createClientFor(app, Role.MANAGER);
    const invalidItem = { ...milkItem, batchNumber: 'B-2', expiryDate: daysFromToday(-1) };
    const items = [milkItem, invalidItem, { ...milkItem, batchNumber: 'B-3' }];

    const response = await client.post('/api/purchases').send({ ...purchase, items });

    expect(response.status).toBe(422);
    expect(await prisma.stockBatch.count()).toBe(0);
  });

  it('rejects a total that does not fit in the database', async () => {
    const { purchase, milkItem } = await buildMilkPurchase();
    const { client } = await createClientFor(app, Role.MANAGER);
    const hugeItem = { ...milkItem, quantity: 1_000_000, costPrice: 1_000_000 };

    const response = await client.post('/api/purchases').send({ ...purchase, items: [hugeItem] });

    expect(response.body.error.code).toBe('PURCHASE_TOTAL_TOO_LARGE');
  });

  it.each([Role.STAFF, Role.AUDITOR])('refuses a %s with 403', async (role) => {
    const { client } = await createClientFor(app, role);

    const response = await client.post('/api/purchases').send({});

    expect(response.status).toBe(403);
  });
});

describe('Duplicate purchases', () => {
  it('S15: warns about the same purchase and points to the first one', async () => {
    const { purchase } = await buildMilkPurchase();
    const { client } = await createClientFor(app, Role.MANAGER);
    const { body: firstPurchase } = await client.post('/api/purchases').send(purchase);

    const response = await client.post('/api/purchases').send(purchase);

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({
      code: 'POSSIBLE_DUPLICATE_PURCHASE',
      details: { purchaseId: firstPurchase.id },
    });
  });

  it('S15: saves the purchase again once it is confirmed', async () => {
    const { purchase } = await buildMilkPurchase();
    const { client } = await createClientFor(app, Role.MANAGER);
    await client.post('/api/purchases').send(purchase);

    const response = await client.post('/api/purchases').send({ ...purchase, confirmDuplicate: true });

    expect(response.status).toBe(201);
  });

  it('does not warn when the quantity is different', async () => {
    const { purchase, milkItem } = await buildMilkPurchase();
    const { client } = await createClientFor(app, Role.MANAGER);
    await client.post('/api/purchases').send(purchase);

    const response = await client
      .post('/api/purchases')
      .send({ ...purchase, items: [{ ...milkItem, quantity: 20 }] });

    expect(response.status).toBe(201);
  });

  it('does not warn after the 10-minute window', async () => {
    const { purchase } = await buildMilkPurchase();
    const { client } = await createClientFor(app, Role.MANAGER);
    await client.post('/api/purchases').send(purchase);
    await prisma.purchase.updateMany({ data: { purchaseDate: addMinutes(new Date(), -11) } });

    const response = await client.post('/api/purchases').send(purchase);

    expect(response.status).toBe(201);
  });

  it('saves only one of two identical purchases sent at the same moment', async () => {
    const { purchase } = await buildMilkPurchase();
    const { client } = await createClientFor(app, Role.MANAGER);

    const responses = await Promise.all([
      client.post('/api/purchases').send(purchase),
      client.post('/api/purchases').send(purchase),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
  });

  it('never saves the same idempotency key twice, even when confirmed', async () => {
    const { purchase } = await buildMilkPurchase();
    const { client } = await createClientFor(app, Role.MANAGER);
    const purchaseWithKey = { ...purchase, idempotencyKey: 'form-1', confirmDuplicate: true };
    await client.post('/api/purchases').send(purchaseWithKey);

    const response = await client.post('/api/purchases').send(purchaseWithKey);

    expect(response.body.error.code).toBe('CONFLICT');
    expect(await prisma.stockBatch.count()).toBe(1);
  });
});

describe('GET /api/purchases', () => {
  it('lets an Auditor list purchases and open one', async () => {
    const { purchase } = await buildMilkPurchase();
    const { client: managerClient } = await createClientFor(app, Role.MANAGER);
    const { body: savedPurchase } = await managerClient.post('/api/purchases').send(purchase);
    const { client: auditorClient } = await createClientFor(app, Role.AUDITOR);

    const { body: purchasePage } = await auditorClient.get('/api/purchases');
    const { body: purchaseDetails } = await auditorClient.get(`/api/purchases/${savedPurchase.id}`);

    expect(purchasePage).toEqual({ entries: [savedPurchase], page: 1, pageSize: 50, totalEntries: 1 });
    expect(purchaseDetails).toEqual(savedPurchase);
  });

  it('refuses Staff with 403', async () => {
    const { client } = await createClientFor(app, Role.STAFF);

    const response = await client.get('/api/purchases');

    expect(response.status).toBe(403);
  });
});
