import { ProductUnit } from '@prisma/client';
import { Decimal } from '../../src/backend/utils/decimal';
import {
  calculateReorderPlan,
  hasEnoughSalesHistory,
  isReorderNeeded,
  type ReorderInput,
} from '../../src/rules/reorder.rules';

// The doc's S47 example: 300 units in 30 days is 10 a day.
function buildInput(changes: Partial<ReorderInput> = {}): ReorderInput {
  return {
    currentStock: new Decimal(40),
    unitsSold: new Decimal(300),
    salesHistoryDays: 30,
    leadDays: 3,
    safetyStock: new Decimal(15),
    daysToCover: 14,
    unit: ProductUnit.PIECE,
    ...changes,
  };
}

describe('reorder rules', () => {
  it('S47: gives reorder point 45 and order quantity 100, so a reorder is suggested', () => {
    const input = buildInput();

    const plan = calculateReorderPlan(input);

    expect(plan.averageDailySales.toNumber()).toBe(10);
    expect(plan.reorderPoint.toNumber()).toBe(45);
    expect(plan.orderQuantity.toNumber()).toBe(100);
    expect(isReorderNeeded(plan, input.currentStock)).toBe(true);
  });

  it('S48: gives no suggestion with fewer than 7 days of sales history', () => {
    expect(hasEnoughSalesHistory(6)).toBe(false);
    expect(hasEnoughSalesHistory(7)).toBe(true);
  });

  it('does not suggest a reorder while stock is above the reorder point', () => {
    const input = buildInput({ currentStock: new Decimal(46) });

    expect(isReorderNeeded(calculateReorderPlan(input), input.currentStock)).toBe(false);
  });

  it('rounds the order quantity up to a whole number for products sold by the piece', () => {
    const plan = calculateReorderPlan(buildInput({ unitsSold: new Decimal(301) }));

    expect(plan.orderQuantity.toNumber()).toBe(101);
  });

  it('keeps up to 3 decimal places for products sold by weight', () => {
    const plan = calculateReorderPlan(buildInput({ unitsSold: new Decimal(301), unit: ProductUnit.KG }));

    expect(plan.orderQuantity.toNumber()).toBe(100.467);
  });
});
