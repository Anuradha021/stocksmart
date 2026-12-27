import { Decimal } from '../../src/backend/utils/decimal';
import { isLowStock, isOutOfStock } from '../../src/rules/stockLevel.rules';

const LIMIT = new Decimal(10);

describe('stock level rules', () => {
  it('counts a product exactly at its limit as low on stock', () => {
    expect(isLowStock(new Decimal(10), LIMIT)).toBe(true);
  });

  it('does not count a product above its limit as low on stock', () => {
    expect(isLowStock(new Decimal(10.5), LIMIT)).toBe(false);
  });

  it('counts zero as out of stock, not as low stock', () => {
    expect(isOutOfStock(new Decimal(0))).toBe(true);
    expect(isLowStock(new Decimal(0), LIMIT)).toBe(false);
  });
});
