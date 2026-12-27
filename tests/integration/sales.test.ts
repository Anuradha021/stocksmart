import { Role } from '@prisma/client';
import { createApp } from '../../src/app';
import { disconnectDatabase, prisma } from '../../src/backend/config/database';
import { AuditAction } from '../../src/backend/constants/auditActions';
import { createClientFor } from '../helpers/api';
import { createMilkProduct } from '../helpers/catalogue';
import { resetDatabase } from '../helpers/database';
import { daysFromToday } from '../helpers/purchases';
import { getBatchQuantities, stockProduct } from '../helpers/sales';

const app = createApp();
const THIS_YEAR = new Date().getFullYear();

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

async function createStockedMilk(quantity = 20) {
  const product = await createMilkProduct();
  await stockProduct(product, [{ batchNumber: 'A', quantity, expiresOn: daysFromToday(30) }]);
  return product;
}

function buildSale(productId: string, quantity: number, changes: object = {}) {
  return { items: [{ productId, quantity }], paymentMode: 'CASH', ...changes };
}

describe('POST /api/sales: the bill', () => {
  it("returns the doc's example bill: 3 x Rs 60 with a 5% discount", async () => {
    const product = await createStockedMilk();
    const { client } = await createClientFor(app, Role.STAFF);
    const discount = { type: 'PERCENT', value: 5 };

    const response = await client
      .post('/api/sales')
      .send(buildSale(product.id, 3, { discount, paymentMode: 'UPI' }));

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      billNumber: `SS-${THIS_YEAR}-000001`,
      items: [{ name: 'Milk 1L', qty: 3, unitPrice: 60, taxRate: 5, lineTotal: 180 }],
      discountAmount: 9,
      taxableValue: 162.86,
      cgst: 4.07,
      sgst: 4.07,
      total: 171,
      paymentMode: 'UPI',
      status: 'COMPLETED',
    });
  });

  it('S28: shows Rs 100 taxable, Rs 2.50 CGST and Rs 2.50 SGST for a price of Rs 105', async () => {
    const product = await createMilkProduct({ sellingPrice: 105 });
    await stockProduct(product, [{ batchNumber: 'A', quantity: 1, expiresOn: daysFromToday(30) }]);
    const { client } = await createClientFor(app, Role.STAFF);

    const response = await client.post('/api/sales').send(buildSale(product.id, 1));

    expect(response.body).toMatchObject({ taxableValue: 100, cgst: 2.5, sgst: 2.5, total: 105 });
  });

  it('numbers the bills one after another, also when they are made at the same moment', async () => {
    const product = await createStockedMilk();
    const { client } = await createClientFor(app, Role.STAFF);

    const responses = await Promise.all(
      [1, 2, 3].map((quantity) => client.post('/api/sales').send(buildSale(product.id, quantity))),
    );

    expect(responses.map((response) => response.body.billNumber).sort()).toEqual([
      `SS-${THIS_YEAR}-000001`,
      `SS-${THIS_YEAR}-000002`,
      `SS-${THIS_YEAR}-000003`,
    ]);
  });

  it('adds up a product that was scanned twice', async () => {
    const product = await createStockedMilk(5);
    const { client } = await createClientFor(app, Role.STAFF);
    const scannedItem = { productId: product.id, quantity: 2 };

    const response = await client
      .post('/api/sales')
      .send({ items: [scannedItem, scannedItem], paymentMode: 'CASH' });

    expect(response.body.items).toEqual([expect.objectContaining({ qty: 4, lineTotal: 240 })]);
  });

  it('S25: keeps the old price on an old bill', async () => {
    const product = await createStockedMilk();
    const { client } = await createClientFor(app, Role.MANAGER);
    const { body: sale } = await client.post('/api/sales').send(buildSale(product.id, 1));

    await client.put(`/api/products/${product.id}`).send({ sellingPrice: 75 });

    const { body: oldBill } = await client.get(`/api/sales/${sale.id}`);
    expect(oldBill).toMatchObject({ total: 60, items: [{ unitPrice: 60 }] });
  });

  it('stores the cost price of the batch, but never shows it on the bill', async () => {
    const product = await createStockedMilk();
    const { client } = await createClientFor(app, Role.STAFF);

    const response = await client.post('/api/sales').send(buildSale(product.id, 1));

    const allocation = await prisma.saleItemBatch.findFirstOrThrow();
    expect(allocation.costPrice.toNumber()).toBe(48);
    expect(JSON.stringify(response.body)).not.toContain('cost');
  });
});

describe('POST /api/sales: stock', () => {
  it('S18: takes 5 units from Batch A and 3 from Batch B', async () => {
    const product = await createMilkProduct();
    await stockProduct(product, [
      { batchNumber: 'B', quantity: 20, expiresOn: daysFromToday(28) },
      { batchNumber: 'A', quantity: 5, expiresOn: daysFromToday(20) },
    ]);
    const { client } = await createClientFor(app, Role.STAFF);

    const response = await client.post('/api/sales').send(buildSale(product.id, 8));

    expect(response.status).toBe(201);
    expect(await getBatchQuantities(product.id)).toEqual({ A: 0, B: 17 });
  });

  it('S19: rejects more than the stock and shows the available quantity', async () => {
    const product = await createStockedMilk(5);
    const { client } = await createClientFor(app, Role.STAFF);

    const response = await client.post('/api/sales').send(buildSale(product.id, 6));

    expect(response.status).toBe(422);
    expect(response.body.error).toMatchObject({
      code: 'INSUFFICIENT_STOCK',
      details: { availableQuantity: 5 },
    });
  });

  it('S20: rejects the sale when only expired stock is left', async () => {
    const product = await createMilkProduct();
    await stockProduct(product, [{ batchNumber: 'A', quantity: 5, expiresOn: daysFromToday(-1) }]);
    const { client } = await createClientFor(app, Role.STAFF);

    const response = await client.post('/api/sales').send(buildSale(product.id, 1));

    expect(response.body.error).toMatchObject({
      code: 'INSUFFICIENT_STOCK',
      details: { availableQuantity: 0 },
    });
  });

  it('S21: sells the oldest batch first when the product has no expiry', async () => {
    const product = await createMilkProduct({ tracksExpiry: false });
    await stockProduct(product, [
      { batchNumber: 'NEW', quantity: 5, receivedDate: new Date('2026-02-01') },
      { batchNumber: 'OLD', quantity: 5, receivedDate: new Date('2026-01-01') },
    ]);
    const { client } = await createClientFor(app, Role.STAFF);

    await client.post('/api/sales').send(buildSale(product.id, 2));

    expect(await getBatchQuantities(product.id)).toEqual({ NEW: 5, OLD: 3 });
  });

  it('S22: sells 1.5 kg of rice', async () => {
    const rice = await createMilkProduct({ productCode: 'RICE', name: 'Rice', unit: 'KG' });
    await stockProduct(rice, [{ batchNumber: 'A', quantity: 10, expiresOn: daysFromToday(90) }]);
    const { client } = await createClientFor(app, Role.STAFF);

    const response = await client.post('/api/sales').send(buildSale(rice.id, 1.5));

    expect(response.body.total).toBe(90);
    expect(await getBatchQuantities(rice.id)).toEqual({ A: 8.5 });
  });

  it('S23: rejects 1.5 packets', async () => {
    const product = await createStockedMilk();
    const { client } = await createClientFor(app, Role.STAFF);

    const response = await client.post('/api/sales').send(buildSale(product.id, 1.5));

    expect(response.body.error.code).toBe('FRACTIONAL_QUANTITY_NOT_ALLOWED');
  });

  it('S24: lets only one of two cashiers sell the last 3 units', async () => {
    const product = await createStockedMilk(3);
    const { client } = await createClientFor(app, Role.STAFF);

    const responses = await Promise.all([
      client.post('/api/sales').send(buildSale(product.id, 3)),
      client.post('/api/sales').send(buildSale(product.id, 3)),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 422]);
    expect(await getBatchQuantities(product.id)).toEqual({ A: 0 });
  });

  it('takes nothing from stock when the second item of the bill fails', async () => {
    const product = await createStockedMilk();
    const emptyProduct = await createMilkProduct({ productCode: 'CURD', name: 'Curd' });
    const { client } = await createClientFor(app, Role.STAFF);
    const items = [product, emptyProduct].map(({ id }) => ({ productId: id, quantity: 1 }));

    const response = await client.post('/api/sales').send({ items, paymentMode: 'CASH' });

    expect(response.status).toBe(422);
    expect(await getBatchQuantities(product.id)).toEqual({ A: 20 });
  });
});

describe('POST /api/sales: discounts', () => {
  it('S26: refuses Staff a 50% discount and takes nothing from stock', async () => {
    const product = await createStockedMilk();
    const { client } = await createClientFor(app, Role.STAFF);
    const discount = { type: 'PERCENT', value: 50 };

    const response = await client.post('/api/sales').send(buildSale(product.id, 1, { discount }));

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('DISCOUNT_LIMIT_EXCEEDED');
    expect(await getBatchQuantities(product.id)).toEqual({ A: 20 });
  });

  it('S27: accepts a 10% discount from a Manager and records who gave it', async () => {
    const product = await createStockedMilk();
    const { user, client } = await createClientFor(app, Role.MANAGER);
    const discount = { type: 'PERCENT', value: 10 };

    const response = await client.post('/api/sales').send(buildSale(product.id, 1, { discount }));

    expect(response.body).toMatchObject({ discountAmount: 6, total: 54 });
    const auditEntry = await prisma.auditLog.findFirstOrThrow({
      where: { action: AuditAction.SALE_COMPLETED },
    });
    expect(auditEntry).toMatchObject({ userId: user.id, newValue: { discountAmount: 6 } });
  });

  it('gives a clearance discount only on units that expire soon', async () => {
    const product = await createMilkProduct();
    await stockProduct(product, [
      { batchNumber: 'SOON', quantity: 1, expiresOn: daysFromToday(2) },
      { batchNumber: 'LATER', quantity: 5, expiresOn: daysFromToday(30) },
    ]);
    const { client } = await createClientFor(app, Role.OWNER);
    const discount = { type: 'EXPIRY_CLEARANCE', value: 20 };

    const response = await client.post('/api/sales').send(buildSale(product.id, 2, { discount }));

    expect(response.body).toMatchObject({ subtotal: 120, discountAmount: 12, total: 108 });
  });
});

describe('POST /api/sales: rejected requests', () => {
  it.each([
    ['S29: an unknown payment mode', { paymentMode: 'BITCOIN' }],
    ['S32: a bill without items', { items: [] }],
    ['a discount type that does not exist', { discount: { type: 'FREE', value: 5 } }],
    ['a discount without a value', { discount: { type: 'PERCENT' } }],
  ])('rejects %s with 400', async (_description, changes) => {
    const product = await createStockedMilk();
    const { client } = await createClientFor(app, Role.STAFF);

    const response = await client.post('/api/sales').send(buildSale(product.id, 1, changes));

    expect(response.status).toBe(400);
  });

  it.each(['S11', 'S32'])('%s: rejects an inactive product', async () => {
    const product = await createStockedMilk();
    await prisma.product.update({ where: { id: product.id }, data: { status: 'INACTIVE' } });
    const { client } = await createClientFor(app, Role.STAFF);

    const response = await client.post('/api/sales').send(buildSale(product.id, 1));

    expect(response.body.error.code).toBe('PRODUCT_INACTIVE');
  });

  it('refuses an Auditor with 403', async () => {
    const { client } = await createClientFor(app, Role.AUDITOR);

    const response = await client.post('/api/sales').send({});

    expect(response.status).toBe(403);
  });

  it('makes one bill when the button is clicked twice, even for the last units', async () => {
    const product = await createStockedMilk(1);
    const { client } = await createClientFor(app, Role.STAFF);
    const sale = buildSale(product.id, 1, { idempotencyKey: 'bill-form-1' });

    const responses = await Promise.all([
      client.post('/api/sales').send(sale),
      client.post('/api/sales').send(sale),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    const rejection = responses.find((response) => response.status === 409);
    expect(rejection?.body.error.details).toEqual({ billNumber: `SS-${THIS_YEAR}-000001` });
  });
});

describe('GET /api/sales', () => {
  async function createStaffSaleAndOwnerSale() {
    const product = await createStockedMilk();
    const { client: staffClient } = await createClientFor(app, Role.STAFF);
    const { client: ownerClient } = await createClientFor(app, Role.OWNER);
    const { body: staffSale } = await staffClient.post('/api/sales').send(buildSale(product.id, 1));
    const { body: ownerSale } = await ownerClient.post('/api/sales').send(buildSale(product.id, 2));
    return { staffClient, staffSale, ownerSale };
  }

  it('shows Staff only their own bills', async () => {
    const { staffClient, staffSale } = await createStaffSaleAndOwnerSale();

    const response = await staffClient.get('/api/sales');

    expect(response.body).toMatchObject({ entries: [staffSale], totalEntries: 1 });
  });

  it('shows an Auditor all bills, newest first', async () => {
    const { staffSale, ownerSale } = await createStaffSaleAndOwnerSale();
    const { client: auditorClient } = await createClientFor(app, Role.AUDITOR);

    const response = await auditorClient.get('/api/sales');

    expect(response.body.entries).toEqual([ownerSale, staffSale]);
  });
});
