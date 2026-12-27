import { addDays, parseCalendarDay } from '../../src/backend/utils/calendarDay';
import { Decimal } from '../../src/backend/utils/decimal';
import { countDaysWithoutSale, isDeadStock, type StockActivity } from '../../src/rules/deadStock.rules';

const TODAY = parseCalendarDay('2026-12-26');
const DEAD_STOCK_DAYS = 30;

function daysAgo(numberOfDays: number): Date {
  return addDays(TODAY, -numberOfDays);
}

function buildActivity(changes: Partial<StockActivity> = {}): StockActivity {
  return {
    quantityInStock: new Decimal(12),
    lastSaleDay: daysAgo(30),
    stockedSinceDay: daysAgo(60),
    ...changes,
  };
}

describe('dead stock rules', () => {
  it('S46: flags a product with stock and no sales for 30 days', () => {
    expect(isDeadStock(buildActivity(), TODAY, DEAD_STOCK_DAYS)).toBe(true);
  });

  it('S46: does not flag a product with zero stock', () => {
    const activity = buildActivity({ quantityInStock: new Decimal(0) });

    expect(isDeadStock(activity, TODAY, DEAD_STOCK_DAYS)).toBe(false);
  });

  it('does not flag a product that sold within the period', () => {
    expect(isDeadStock(buildActivity({ lastSaleDay: daysAgo(29) }), TODAY, DEAD_STOCK_DAYS)).toBe(false);
  });

  it('does not flag stock that arrived too recently to have had a chance to sell', () => {
    const activity = buildActivity({ lastSaleDay: null, stockedSinceDay: daysAgo(5) });

    expect(isDeadStock(activity, TODAY, DEAD_STOCK_DAYS)).toBe(false);
  });

  it('counts the days from when the stock arrived if the product never sold', () => {
    const activity = buildActivity({ lastSaleDay: null, stockedSinceDay: daysAgo(45) });

    expect(countDaysWithoutSale(activity, TODAY)).toBe(45);
  });
});
