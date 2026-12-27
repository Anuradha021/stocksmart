import { countDaysBetween } from '../backend/utils/calendarDay';
import type { Decimal } from '../backend/utils/decimal';

export interface StockActivity {
  quantityInStock: Decimal;
  lastSaleDay: Date | null;
  // When the oldest stock still on the shelf arrived.
  stockedSinceDay: Date;
}

// Stock that arrived recently has not had the chance to sell yet, so the clock starts at the later
// of the last sale and the arrival of the oldest stock still held.
export function countDaysWithoutSale({ lastSaleDay, stockedSinceDay }: StockActivity, today: Date): number {
  const lastMovementDay = lastSaleDay && lastSaleDay > stockedSinceDay ? lastSaleDay : stockedSinceDay;
  return countDaysBetween(lastMovementDay, today);
}

export function isDeadStock(activity: StockActivity, today: Date, deadStockDays: number): boolean {
  return activity.quantityInStock.greaterThan(0) && countDaysWithoutSale(activity, today) >= deadStockDays;
}
