import type TestAgent from 'supertest/lib/agent';
import { addDays, formatCalendarDay, toCalendarDay } from '../../src/backend/utils/calendarDay';
import { createFreshDairySupplier, createMilkProduct } from './catalogue';

export function daysFromToday(numberOfDays: number): string {
  return formatCalendarDay(addDays(toCalendarDay(new Date()), numberOfDays));
}

// A valid purchase of 50 packets of milk; the supplier and product are created first.
export async function buildMilkPurchase() {
  const supplier = await createFreshDairySupplier();
  const product = await createMilkProduct();
  const milkItem = {
    productId: product.id,
    quantity: 50,
    costPrice: 48,
    batchNumber: 'B-1021',
    expiryDate: daysFromToday(30),
  };
  return { supplier, product, milkItem, purchase: { supplierId: supplier.id, items: [milkItem] } };
}

// Buys the 50 packets through the API and returns the batch that was created.
export async function purchaseMilk(managerClient: TestAgent) {
  const { supplier, product, purchase } = await buildMilkPurchase();
  const response = await managerClient.post('/api/purchases').send(purchase);
  if (response.status !== 201) throw new Error(`Test purchase failed: ${JSON.stringify(response.body)}`);
  const batchId: string = response.body.items[0].batchId;
  return { supplier, product, batchId };
}
