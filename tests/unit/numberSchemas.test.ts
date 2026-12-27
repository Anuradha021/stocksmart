import { positiveMoneySchema, stockLevelSchema } from '../../src/backend/dto/common.dto';

// Learning tests: computers store 0.07 or 19.99 inexactly, so these prove that zod's
// multipleOf() still accepts every normal price and quantity.
describe('positiveMoneySchema', () => {
  it.each([0.01, 0.07, 1.1, 19.99, 1234.56, 99_999_999.99])('accepts the price %d', (price) => {
    expect(positiveMoneySchema.safeParse(price).success).toBe(true);
  });

  it.each([0, -5, 19.999, 100_000_000])('rejects the price %d', (price) => {
    expect(positiveMoneySchema.safeParse(price).success).toBe(false);
  });
});

describe('stockLevelSchema', () => {
  it.each([0, 0.001, 0.125, 2.675, 999_999_999.999])('accepts the quantity %d', (quantity) => {
    expect(stockLevelSchema.safeParse(quantity).success).toBe(true);
  });

  it.each([-1, 0.0001])('rejects the quantity %d', (quantity) => {
    expect(stockLevelSchema.safeParse(quantity).success).toBe(false);
  });
});
