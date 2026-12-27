import type { Product } from '@prisma/client';
import { prisma } from '../../src/backend/config/database';
import { parseCalendarDay } from '../../src/backend/utils/calendarDay';
import { createTestUser } from './users';
import { createFreshDairySupplier } from './catalogue';

interface BatchInput {
  batchNumber: string;
  quantity: number;
  expiresOn?: string;
  receivedDate?: Date;
}

// Puts batches straight into the database, so a test can also have stock that is already
// expired or that arrived on an earlier day, which the purchase API rightly does not allow.
export async function stockProduct(product: Product, batches: BatchInput[]): Promise<void> {
  const supplier = await createFreshDairySupplier();
  const buyer = await createTestUser({ username: `buyer-${product.productCode}`, role: 'MANAGER' });
  for (const { batchNumber, quantity, expiresOn, receivedDate } of batches) {
    const expiryDate = expiresOn ? parseCalendarDay(expiresOn) : null;
    const item = { productId: product.id, batchNumber, costPrice: 48, expiryDate };
    const batch = { ...item, quantityReceived: quantity, quantityRemaining: quantity, receivedDate };
    await prisma.purchase.create({
      data: {
        supplierId: supplier.id,
        createdById: buyer.id,
        totalCost: 48 * quantity,
        items: { create: { ...item, quantity, batch: { create: batch } } },
      },
    });
  }
}

export async function getBatchQuantities(productId: string): Promise<Record<string, number>> {
  const batches = await prisma.stockBatch.findMany({ where: { productId } });
  return Object.fromEntries(
    batches.map(({ batchNumber, quantityRemaining }) => [batchNumber, quantityRemaining.toNumber()]),
  );
}
