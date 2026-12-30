import { Role } from '@prisma/client';
import type TestAgent from 'supertest/lib/agent';
import { createApp } from '../../src/app';
import { disconnectDatabase, prisma } from '../../src/backend/config/database';
import { parseCalendarDay } from '../../src/backend/utils/calendarDay';
import { createClientFor } from '../helpers/api';
import { createMilkProduct } from '../helpers/catalogue';
import { resetDatabase } from '../helpers/database';
import { daysFromToday } from '../helpers/purchases';
import { moveSalesBack, stockProduct } from '../helpers/sales';

const app = createApp();

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

async function sell(client: TestAgent, productId: string, quantity: number, discount?: object) {
  const response = await client
    .post('/api/sales')
    .send({ items: [{ productId, quantity }], paymentMode: 'CASH', discount });
  if (response.status !== 201) throw new Error(`Test sale failed: ${JSON.stringify(response.body)}`);
  return response.body;
}

// S50 setup: Batch A (5 units at cost Rs 40) runs out, so 3 more units come from Batch B (cost Rs 45).
// 8 x Rs 60 = Rs 480, less a 10% discount = Rs 432 paid, of which Rs 411.43 is without GST.
async function sellMilkFromTwoBatches() {
  const product = await createMilkProduct();
  await stockProduct(product, [
    { batchNumber: 'A', quantity: 5, expiresOn: daysFromToday(5), costPrice: 40 },
    { batchNumber: 'B', quantity: 20, expiresOn: daysFromToday(20), costPrice: 45 },
  ]);
  const { client } = await createClientFor(app, Role.MANAGER);
  await sell(client, product.id, 8, { type: 'PERCENT', value: 10 });
  return { product, client };
}

// One batch of milk (cost Rs 48, sold at Rs 60 incl. 5% GST) so the profit numbers are easy to follow.
async function sellThreeMilkFromOneBatch() {
  const product = await createMilkProduct();
  await stockProduct(product, [{ batchNumber: 'A', quantity: 20, expiresOn: daysFromToday(10) }]);
  const { client } = await createClientFor(app, Role.MANAGER);
  const bill = await sell(client, product.id, 3);
  return { client, saleItemId: bill.items[0].saleItemId as string, billId: bill.id as string };
}

function returnOneUnit(client: TestAgent, saleId: string, saleItemId: string) {
  return client.post(`/api/sales/${saleId}/returns`).send({
    items: [{ saleItemId, quantity: 1, reason: 'NOT_NEEDED' }],
  });
}

describe('GET /api/reports/profit', () => {
  it('S50: uses the cost price of each batch actually sold, after the discount', async () => {
    const { client } = await sellMilkFromTwoBatches();

    const response = await client.get('/api/reports/profit');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ revenue: 411.43, cost: 335, profit: 76.43, marginPercent: 18.58 });
    expect(response.body.products).toEqual([
      expect.objectContaining({ productName: 'Milk 1L', quantitySold: 8 }),
    ]);
  });

  it('leaves out returned units and cancelled bills', async () => {
    const { product, client } = await sellMilkFromTwoBatches();
    const secondBill = await sell(client, product.id, 2);
    await client.post(`/api/sales/${secondBill.id}/cancel`).send({ reason: 'Wrong bill' });

    const response = await client.get('/api/reports/profit');

    expect(response.body.products[0].quantitySold).toBe(8);
  });

  it('keeps the cost of a written-off return, so goods the shop lost still count against profit', async () => {
    const { client, saleItemId, billId } = await sellThreeMilkFromOneBatch();
    await prisma.stockBatch.updateMany({ data: { expiryDate: parseCalendarDay(daysFromToday(-1)) } });

    const returnResponse = await returnOneUnit(client, billId, saleItemId);
    const response = await client.get('/api/reports/profit');

    expect(returnResponse.body.items[0].outcome).toBe('WRITTEN_OFF');
    expect(response.body).toMatchObject({ revenue: 114.29, cost: 144, profit: -29.71 });
    expect(response.body.products[0].quantitySold).toBe(2);
  });

  it('drops the cost of a restocked return, which went back into stock', async () => {
    const { client, saleItemId, billId } = await sellThreeMilkFromOneBatch();

    const returnResponse = await returnOneUnit(client, billId, saleItemId);
    const response = await client.get('/api/reports/profit');

    expect(returnResponse.body.items[0].outcome).toBe('RESTOCKED');
    expect(response.body).toMatchObject({ revenue: 114.29, cost: 96, profit: 18.29 });
    expect(response.body.products[0].quantitySold).toBe(2);
  });

  it('removes a restocked unit at its own batch cost, not the line average', async () => {
    const product = await createMilkProduct();
    await stockProduct(product, [
      { batchNumber: 'A', quantity: 5, expiresOn: daysFromToday(5), costPrice: 40 },
      { batchNumber: 'B', quantity: 20, expiresOn: daysFromToday(20), costPrice: 45 },
    ]);
    const { client } = await createClientFor(app, Role.MANAGER);
    const bill = await sell(client, product.id, 8);

    // The last unit sold came from Batch B (cost Rs 45), so cost drops by exactly 45: 335 - 45 = 290.
    const returnResponse = await returnOneUnit(client, bill.id, bill.items[0].saleItemId);
    const response = await client.get('/api/reports/profit');

    expect(returnResponse.body.items[0]).toMatchObject({ outcome: 'RESTOCKED', batchNumber: 'B' });
    expect(response.body).toMatchObject({ revenue: 400, cost: 290, profit: 110 });
  });
});

describe('a return counts in the month it happens, not the month of the sale', () => {
  const NOVEMBER = { from: '2026-11-01', to: '2026-11-30' };
  const DECEMBER = { from: '2026-12-01', to: '2026-12-31' };

  // Sells 10 milk (Rs 600) in November, then returns 4 of them in December.
  async function sellInNovemberReturnInDecember() {
    const product = await createMilkProduct();
    await stockProduct(product, [{ batchNumber: 'A', quantity: 20, expiresOn: daysFromToday(60) }]);
    const { client } = await createClientFor(app, Role.MANAGER);
    const bill = await sell(client, product.id, 10);
    await client
      .post(`/api/sales/${bill.id}/returns`)
      .send({ items: [{ saleItemId: bill.items[0].saleItemId, quantity: 4, reason: 'NOT_NEEDED' }] });

    await prisma.sale.update({ where: { id: bill.id }, data: { saleDate: new Date('2026-11-15T10:00:00') } });
    await prisma.saleReturn.updateMany({ data: { returnDate: new Date('2026-12-15T10:00:00') } });
    return client;
  }

  it('leaves November sales untouched by a December return', async () => {
    const client = await sellInNovemberReturnInDecember();

    const november = await client.get('/api/reports/sales').query(NOVEMBER);

    expect(november.body).toMatchObject({ billCount: 1, salesAmount: 600 });
    expect(november.body.products[0].quantitySold).toBe(10);
  });

  it('keeps the finished month profit stable after a later return, for GST filing', async () => {
    const client = await sellInNovemberReturnInDecember();

    const november = await client.get('/api/reports/profit').query(NOVEMBER);

    expect(november.body).toMatchObject({ revenue: 571.43, cost: 480, profit: 91.43 });
  });

  it('subtracts the refund in December, the month the return happened', async () => {
    const client = await sellInNovemberReturnInDecember();

    const december = await client.get('/api/reports/sales').query(DECEMBER);

    expect(december.body.salesAmount).toBe(-240);
    expect(december.body.products[0].quantitySold).toBe(-4);
  });

  it('keeps the finished month GST on the full sale, ignoring the later return', async () => {
    const client = await sellInNovemberReturnInDecember();

    const november = await client.get('/api/reports/gst-summary').query(NOVEMBER);

    expect(november.body.rates).toEqual([
      { taxRate: 5, salesAmount: 600, taxableValue: 571.42, cgst: 14.29, sgst: 14.29, totalTax: 28.58 },
    ]);
  });
});

describe('GET /api/reports/sales', () => {
  it('counts bills and the amount paid after discounts', async () => {
    const { client } = await sellMilkFromTwoBatches();

    const response = await client.get('/api/reports/sales');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ billCount: 1, salesAmount: 432 });
  });

  it('filters by the staff member who made the bill', async () => {
    const { product } = await sellMilkFromTwoBatches();
    const { client: staffClient, user: staff } = await createClientFor(app, Role.STAFF);
    await sell(staffClient, product.id, 1);
    const { client: ownerClient } = await createClientFor(app, Role.OWNER);

    const response = await ownerClient.get('/api/reports/sales').query({ staffId: staff.id });

    expect(response.body).toMatchObject({ billCount: 1, salesAmount: 60 });
  });

  it('shows nothing for a period before the sales', async () => {
    const { client } = await sellMilkFromTwoBatches();

    const response = await client.get('/api/reports/sales').query({ from: '2020-01-01', to: '2020-01-31' });

    expect(response.body).toMatchObject({ from: '2020-01-01', to: '2020-01-31', billCount: 0, products: [] });
  });

  it('rejects a period whose start is after its end with 400', async () => {
    const { client } = await createClientFor(app, Role.MANAGER);

    const response = await client.get('/api/reports/sales').query({ from: '2026-12-31', to: '2026-12-01' });

    expect(response.status).toBe(400);
  });
});

describe('GET /api/reports/gst-summary', () => {
  it('splits the tax collected at each rate equally into CGST and SGST', async () => {
    const { client } = await sellMilkFromTwoBatches();

    const response = await client.get('/api/reports/gst-summary');

    expect(response.body.rates).toEqual([
      { taxRate: 5, salesAmount: 432, taxableValue: 411.42, cgst: 10.29, sgst: 10.29, totalTax: 20.58 },
    ]);
    expect(response.body.total.totalTax).toBe(20.58);
  });
});

describe('GET /api/reports/reorder', () => {
  // S47 numbers: 300 sold in the last 30 days is 10 a day; lead days 3, safety stock 15, stock 40.
  async function createMilkWithSalesHistory(daysOfHistory: number) {
    const product = await createMilkProduct({ leadDays: 3, safetyStock: 15 });
    await stockProduct(product, [{ batchNumber: 'A', quantity: 340, expiresOn: daysFromToday(60) }]);
    const { client } = await createClientFor(app, Role.MANAGER);
    await sell(client, product.id, 300);
    await moveSalesBack(daysOfHistory);
    return client;
  }

  it('S47: suggests a reorder at reorder point 45 with an order quantity of 100', async () => {
    const client = await createMilkWithSalesHistory(30);

    const response = await client.get('/api/reports/reorder');

    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      expect.objectContaining({
        currentStock: 40,
        averageDailySales: 10,
        reorderPoint: 45,
        orderQuantity: 100,
      }),
    ]);
  });

  it('divides a new product by the days it has been on sale, not the full 30-day window', async () => {
    const product = await createMilkProduct({ leadDays: 3, safetyStock: 15 });
    await stockProduct(product, [{ batchNumber: 'A', quantity: 110, expiresOn: daysFromToday(60) }]);
    const { client } = await createClientFor(app, Role.MANAGER);
    await sell(client, product.id, 70);
    await moveSalesBack(7);

    const response = await client.get('/api/reports/reorder');

    // 70 units over 7 days is 10 a day, not 70 / 30 = 2.33, so the shop reorders in time.
    expect(response.body).toEqual([
      expect.objectContaining({
        currentStock: 40,
        averageDailySales: 10,
        reorderPoint: 45,
        orderQuantity: 100,
      }),
    ]);
  });

  it('S48: gives no reorder suggestion with fewer than 7 days of sales history', async () => {
    const client = await createMilkWithSalesHistory(3);

    const response = await client.get('/api/reports/reorder');

    expect(response.body).toEqual([]);
  });

  it('S47: the daily check turns the suggestion into a REORDER_SUGGESTION alert', async () => {
    const client = await createMilkWithSalesHistory(30);

    await client.post('/api/alerts/run-checks');

    const alerts = (await client.get('/api/alerts')).body;
    expect(alerts.map((alert: { type: string }) => alert.type)).toContain('REORDER_SUGGESTION');
  });

  it('is closed to the Auditor, who may see other reports', async () => {
    const { client } = await createClientFor(app, Role.AUDITOR);

    const response = await client.get('/api/reports/reorder');

    expect(response.status).toBe(403);
  });
});

describe('GET /api/reports/dead-stock', () => {
  it('lists a product with stock that has not sold for 30 days', async () => {
    const product = await createMilkProduct({
      productCode: 'BUCKET',
      name: 'Steel bucket',
      tracksExpiry: false,
    });
    const fortyDaysAgo = new Date();
    fortyDaysAgo.setDate(fortyDaysAgo.getDate() - 40);
    await stockProduct(product, [{ batchNumber: 'BK-1', quantity: 12, receivedDate: fortyDaysAgo }]);
    const { client } = await createClientFor(app, Role.AUDITOR);

    const response = await client.get('/api/reports/dead-stock');

    expect(response.body).toEqual([
      expect.objectContaining({
        productName: 'Steel bucket',
        quantityInStock: 12,
        lastSaleDate: null,
        daysWithoutSale: 40,
      }),
    ]);
  });
});

describe('GET /api/reports/top-products', () => {
  it('lists fast movers by quantity sold and puts unsold products among the slow movers', async () => {
    const { client } = await sellMilkFromTwoBatches();
    await createMilkProduct({ productCode: 'CURD', name: 'Curd 500g' });

    const response = await client.get('/api/reports/top-products').query({ limit: 1 });

    expect(response.body.fastMoving).toEqual([
      expect.objectContaining({ productName: 'Milk 1L', quantitySold: 8 }),
    ]);
    expect(response.body.slowMoving).toEqual([
      expect.objectContaining({ productName: 'Curd 500g', quantitySold: 0 }),
    ]);
  });
});

describe('report access', () => {
  it('S49: the Auditor opens the profit report and audit logs read-only, and a sale is rejected with 403', async () => {
    const { product } = await sellMilkFromTwoBatches();
    const { client } = await createClientFor(app, Role.AUDITOR);

    const profitResponse = await client.get('/api/reports/profit');
    const auditLogResponse = await client.get('/api/audit-logs');
    const saleResponse = await client
      .post('/api/sales')
      .send({ items: [{ productId: product.id, quantity: 1 }], paymentMode: 'CASH' });

    expect(profitResponse.status).toBe(200);
    expect(auditLogResponse.status).toBe(200);
    expect(saleResponse.status).toBe(403);
  });

  it('rejects Staff asking for the profit report with 403', async () => {
    const { client } = await createClientFor(app, Role.STAFF);

    const response = await client.get('/api/reports/profit');

    expect(response.status).toBe(403);
  });
});
