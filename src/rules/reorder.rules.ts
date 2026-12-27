import type { ProductUnit } from '@prisma/client';
import { Decimal } from '../backend/utils/decimal';
import { allowsFractionalQuantity } from './quantity.rules';

// From the doc's reorder rule: with less history the average is not trustworthy yet.
export const MINIMUM_SALES_HISTORY_DAYS = 7;
const QUANTITY_DECIMAL_PLACES = 3;

export interface ReorderInput {
  currentStock: Decimal;
  unitsSold: Decimal;
  salesHistoryDays: number;
  leadDays: number;
  safetyStock: Decimal;
  daysToCover: number;
  unit: ProductUnit;
}

export interface ReorderPlan {
  averageDailySales: Decimal;
  reorderPoint: Decimal;
  orderQuantity: Decimal;
}

export function hasEnoughSalesHistory(daysSinceFirstSale: number): boolean {
  return daysSinceFirstSale >= MINIMUM_SALES_HISTORY_DAYS;
}

// Reorder point = (average daily sales x lead days) + safety stock
// Order quantity = (average daily sales x days to cover) - current stock
export function calculateReorderPlan(input: ReorderInput): ReorderPlan {
  const averageDailySales = input.unitsSold.dividedBy(input.salesHistoryDays);
  const reorderPoint = averageDailySales.times(input.leadDays).plus(input.safetyStock);
  const neededQuantity = averageDailySales.times(input.daysToCover).minus(input.currentStock);
  return { averageDailySales, reorderPoint, orderQuantity: roundUpForUnit(neededQuantity, input.unit) };
}

// Stock at the reorder point needs an order, unless the days to cover are already in stock.
export function isReorderNeeded(plan: ReorderPlan, currentStock: Decimal): boolean {
  return currentStock.lessThanOrEqualTo(plan.reorderPoint) && plan.orderQuantity.greaterThan(0);
}

// Rounding up, because ordering slightly too much is safer than running out; pieces stay whole.
function roundUpForUnit(quantity: Decimal, unit: ProductUnit): Decimal {
  const decimalPlaces = allowsFractionalQuantity(unit) ? QUANTITY_DECIMAL_PLACES : 0;
  return Decimal.max(quantity, 0).toDecimalPlaces(decimalPlaces, Decimal.ROUND_UP);
}
