import { Role } from '@prisma/client';
import { createApp } from '../../src/app';
import { disconnectDatabase, prisma } from '../../src/backend/config/database';
import { createClientFor } from '../helpers/api';
import { FRESH_DAIRY, createFreshDairySupplier, createMilkProduct } from '../helpers/catalogue';
import { resetDatabase } from '../helpers/database';

const app = createApp();

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

describe('POST /api/suppliers', () => {
  it.each([Role.OWNER, Role.MANAGER])('lets a %s add a supplier', async (role) => {
    const { client } = await createClientFor(app, role);

    const response = await client.post('/api/suppliers').send(FRESH_DAIRY);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ ...FRESH_DAIRY, isActive: true });
  });

  it.each([Role.STAFF, Role.AUDITOR])('refuses a %s with 403', async (role) => {
    const { client } = await createClientFor(app, role);

    const response = await client.post('/api/suppliers').send(FRESH_DAIRY);

    expect(response.status).toBe(403);
  });

  it('rejects a phone number with letters with 400', async () => {
    const { client } = await createClientFor(app, Role.MANAGER);

    const response = await client.post('/api/suppliers').send({ ...FRESH_DAIRY, phone: 'call-me' });

    expect(response.status).toBe(400);
  });
});

describe('GET /api/suppliers', () => {
  it.each([
    [Role.OWNER, 200],
    [Role.MANAGER, 200],
    [Role.AUDITOR, 200],
    [Role.STAFF, 403],
  ])('answers a %s with %d', async (role, expectedStatus) => {
    const { client } = await createClientFor(app, role);

    const response = await client.get('/api/suppliers');

    expect(response.status).toBe(expectedStatus);
  });
});

describe('PUT /api/suppliers/:id', () => {
  it('removes the email when it is set to null', async () => {
    const supplier = await createFreshDairySupplier();
    const { client } = await createClientFor(app, Role.MANAGER);

    const response = await client.put(`/api/suppliers/${supplier.id}`).send({ email: null });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ name: 'Fresh Dairy', email: null });
  });
});

describe('PATCH /api/suppliers/:id/deactivate', () => {
  it('deactivates the supplier once', async () => {
    const supplier = await createFreshDairySupplier();
    const { client } = await createClientFor(app, Role.MANAGER);

    const firstResponse = await client.patch(`/api/suppliers/${supplier.id}/deactivate`);
    const secondResponse = await client.patch(`/api/suppliers/${supplier.id}/deactivate`);

    expect(firstResponse.body.isActive).toBe(false);
    expect(secondResponse.status).toBe(422);
  });
});

describe('GET /api/suppliers/:id/history', () => {
  // The purchase and return APIs arrive in Phase 3, so the rows are inserted directly.
  async function recordPurchaseWithReturn(supplierId: string, userId: string) {
    const product = await createMilkProduct();
    const purchase = await prisma.purchase.create({
      data: {
        supplierId,
        createdById: userId,
        totalCost: 1000,
        items: { create: { productId: product.id, quantity: 20, costPrice: 50, batchNumber: 'A' } },
      },
      include: { items: true },
    });
    const batch = await prisma.stockBatch.create({
      data: {
        productId: product.id,
        purchaseItemId: purchase.items[0]!.id,
        batchNumber: 'A',
        quantityReceived: 20,
        quantityRemaining: 17,
        costPrice: 50,
      },
    });
    await prisma.purchaseReturn.create({
      data: { supplierId, batchId: batch.id, quantity: 3, reason: 'DAMAGED', createdById: userId },
    });
  }

  it('shows purchases, returns and cost prices to an Auditor', async () => {
    const supplier = await createFreshDairySupplier();
    const { user, client } = await createClientFor(app, Role.AUDITOR);
    await recordPurchaseWithReturn(supplier.id, user.id);

    const response = await client.get(`/api/suppliers/${supplier.id}/history`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      supplier: { name: 'Fresh Dairy' },
      purchases: [{ totalCost: 1000, items: [{ productName: 'Milk 1L', quantity: 20 }] }],
      purchaseReturns: [{ productName: 'Milk 1L', batchNumber: 'A', quantity: 3, reason: 'DAMAGED' }],
      priceHistory: [{ productName: 'Milk 1L', costPrice: 50 }],
    });
  });

  it('shows empty lists for a new supplier', async () => {
    const supplier = await createFreshDairySupplier();
    const { client } = await createClientFor(app, Role.MANAGER);

    const response = await client.get(`/api/suppliers/${supplier.id}/history`);

    expect(response.body).toMatchObject({ purchases: [], purchaseReturns: [], priceHistory: [] });
  });
});
