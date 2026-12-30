import { Role } from '@prisma/client';
import { createApp } from '../../src/app';
import { disconnectDatabase, prisma } from '../../src/backend/config/database';
import { AuditAction } from '../../src/backend/constants/auditActions';
import { createClientFor } from '../helpers/api';
import { MILK, createDairyCategory, createMilkProduct } from '../helpers/catalogue';
import { resetDatabase } from '../helpers/database';
import { purchaseMilk } from '../helpers/purchases';

const app = createApp();

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

describe('POST /api/products', () => {
  it.each([Role.OWNER, Role.MANAGER])('lets a %s add a product', async (role) => {
    await createDairyCategory();
    const { client } = await createClientFor(app, role);

    const response = await client.post('/api/products').send(MILK);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ ...MILK, status: 'ACTIVE' });
  });

  it.each([Role.STAFF, Role.AUDITOR])('refuses a %s with 403', async (role) => {
    const { client } = await createClientFor(app, role);

    const response = await client.post('/api/products').send(MILK);

    expect(response.status).toBe(403);
  });

  it.each([0, -60])('S7: rejects the selling price %d with a validation error', async (sellingPrice) => {
    await createDairyCategory();
    const { client } = await createClientFor(app, Role.MANAGER);

    const response = await client.post('/api/products').send({ ...MILK, sellingPrice });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('S8: rejects a duplicate product code, ignoring upper and lower case', async () => {
    await createMilkProduct();
    const { client } = await createClientFor(app, Role.MANAGER);

    const response = await client.post('/api/products').send({ ...MILK, productCode: 'milk-1l' });

    expect(response.status).toBe(409);
    expect(response.body.error.message).toContain('MILK-1L');
  });

  it('saves only one product when the same code is submitted twice at the same moment', async () => {
    await createDairyCategory();
    const { client } = await createClientFor(app, Role.MANAGER);

    const responses = await Promise.all([
      client.post('/api/products').send(MILK),
      client.post('/api/products').send(MILK),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
  });

  it('answers 404 for an unknown category', async () => {
    const { client } = await createClientFor(app, Role.MANAGER);

    const response = await client.post('/api/products').send(MILK);

    expect(response.status).toBe(404);
  });
});

describe('GET /api/products', () => {
  async function createMilkAndInactiveCurd() {
    await createMilkProduct();
    await createMilkProduct({ productCode: 'CURD-500G', name: 'Curd 500g', status: 'INACTIVE' });
  }

  it.each([
    ['part of the name, in any case', 'search=mIlK', ['MILK-1L']],
    ['part of the product code', 'search=500', ['CURD-500G']],
    ['category', 'category=dairy', ['CURD-500G', 'MILK-1L']],
    ['status', 'status=ACTIVE', ['MILK-1L']],
    ['a search that matches nothing', 'search=soap', []],
  ])('filters by %s', async (_description, query, expectedCodes) => {
    await createMilkAndInactiveCurd();
    const { client } = await createClientFor(app, Role.STAFF);

    const response = await client.get(`/api/products?${query}`);

    expect(response.status).toBe(200);
    expect(response.body.map((product: { productCode: string }) => product.productCode)).toEqual(
      expectedCodes,
    );
  });

  it('rejects an unknown status with 400', async () => {
    const { client } = await createClientFor(app, Role.STAFF);

    const response = await client.get('/api/products?status=SOLD');

    expect(response.status).toBe(400);
  });
});

describe('GET /api/products/:id', () => {
  it.each(Object.values(Role))('shows one product to a %s', async (role) => {
    const product = await createMilkProduct();
    const { client } = await createClientFor(app, role);

    const response = await client.get(`/api/products/${product.id}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ...MILK, id: product.id, status: 'ACTIVE' });
  });
});

describe('PUT /api/products/:id', () => {
  it('S12: lets a Manager change the price and logs the old and new price', async () => {
    const product = await createMilkProduct();
    const { user, client } = await createClientFor(app, Role.MANAGER);

    const response = await client.put(`/api/products/${product.id}`).send({ sellingPrice: 64.5 });

    expect(response.status).toBe(200);
    expect(response.body.sellingPrice).toBe(64.5);
    const auditEntry = await prisma.auditLog.findFirstOrThrow({
      where: { action: AuditAction.PRODUCT_UPDATED },
    });
    expect(auditEntry).toMatchObject({
      userId: user.id,
      entityId: product.id,
      oldValue: { sellingPrice: 60 },
      newValue: { sellingPrice: 64.5 },
    });
  });

  it('refuses Staff with 403', async () => {
    const product = await createMilkProduct();
    const { client } = await createClientFor(app, Role.STAFF);

    const response = await client.put(`/api/products/${product.id}`).send({ sellingPrice: 1 });

    expect(response.status).toBe(403);
  });

  it('changes the unit of a product that has never been bought or sold', async () => {
    const product = await createMilkProduct();
    const { client } = await createClientFor(app, Role.MANAGER);

    const response = await client.put(`/api/products/${product.id}`).send({ unit: 'KG' });

    expect(response.status).toBe(200);
    expect(response.body.unit).toBe('KG');
  });

  it('rejects a unit change with 422 once the product has a purchase', async () => {
    const { client } = await createClientFor(app, Role.MANAGER);
    const { product } = await purchaseMilk(client);

    const response = await client.put(`/api/products/${product.id}`).send({ unit: 'KG' });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('UNIT_CHANGE_NOT_ALLOWED');
  });
});

describe('PATCH /api/products/:id/deactivate', () => {
  it('keeps the deactivated product visible', async () => {
    const product = await createMilkProduct();
    const { client } = await createClientFor(app, Role.MANAGER);

    const response = await client.patch(`/api/products/${product.id}/deactivate`);

    expect(response.status).toBe(200);
    const { body: visibleProduct } = await client.get(`/api/products/${product.id}`);
    expect(visibleProduct.status).toBe('INACTIVE');
  });

  it('answers 422 when the product is already inactive', async () => {
    const product = await createMilkProduct();
    const { client } = await createClientFor(app, Role.MANAGER);
    await client.patch(`/api/products/${product.id}/deactivate`);

    const response = await client.patch(`/api/products/${product.id}/deactivate`);

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('PRODUCT_ALREADY_INACTIVE');
  });
});
