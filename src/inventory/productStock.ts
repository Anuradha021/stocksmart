import type { ProductWithStock } from '../backend/repositories/stockBatch.repository';
import { toCalendarDay } from '../backend/utils/calendarDay';
import { sumDecimals, type Decimal } from '../backend/utils/decimal';
import { isExpired } from '../rules/expiry.rules';

export function getQuantityInStock(product: ProductWithStock): Decimal {
  return sumDecimals(product.batches.map((batch) => batch.quantityRemaining));
}

export function getExpiredQuantity(product: ProductWithStock, today: Date): Decimal {
  const expiredBatches = product.batches.filter((batch) => isExpired({ ...batch, product }, today));
  return sumDecimals(expiredBatches.map((batch) => batch.quantityRemaining));
}

// Expired units are still on the shelf but cannot be sold, so they do not count as stock to sell.
export function getSellableQuantity(product: ProductWithStock, today: Date): Decimal {
  return getQuantityInStock(product).minus(getExpiredQuantity(product, today));
}

// The day the oldest stock still held arrived; null when nothing is in stock.
export function getStockedSinceDay(product: ProductWithStock): Date | null {
  const receivedDays = product.batches.map((batch) => toCalendarDay(batch.receivedDate).getTime());
  return receivedDays.length > 0 ? new Date(Math.min(...receivedDays)) : null;
}
