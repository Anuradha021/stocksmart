import { DiscountType } from '@prisma/client';
import { Decimal, sumDecimals } from '../../backend/utils/decimal';

const ONE_HUNDRED_PERCENT = 100;

export interface DiscountableLine {
  lineTotal: Decimal;
  // The part of the line total that comes from batches close to their expiry date.
  nearExpiryTotal: Decimal;
}

// Strategy pattern: each class knows one way to give a discount. It answers "how much is taken
// off each line?", not yet rounded. A new kind of discount is a new class.
export interface IDiscountStrategy {
  calculateLineDiscounts(lines: DiscountableLine[], value: Decimal): Decimal[];
}

export class NoDiscountStrategy implements IDiscountStrategy {
  calculateLineDiscounts(lines: DiscountableLine[]): Decimal[] {
    return lines.map(() => new Decimal(0));
  }
}

export class PercentageDiscountStrategy implements IDiscountStrategy {
  calculateLineDiscounts(lines: DiscountableLine[], percent: Decimal): Decimal[] {
    return lines.map(({ lineTotal }) => lineTotal.times(percent).dividedBy(ONE_HUNDRED_PERCENT));
  }
}

// A flat amount is shared by all lines, in proportion to their size.
export class FlatDiscountStrategy implements IDiscountStrategy {
  calculateLineDiscounts(lines: DiscountableLine[], amount: Decimal): Decimal[] {
    const subtotal = sumDecimals(lines.map(({ lineTotal }) => lineTotal));
    return lines.map(({ lineTotal }) => lineTotal.times(amount).dividedBy(subtotal));
  }
}

// Finds the stock close to expiry by itself and gives the percentage only on that part.
export class ExpiryClearanceDiscountStrategy implements IDiscountStrategy {
  calculateLineDiscounts(lines: DiscountableLine[], percent: Decimal): Decimal[] {
    return lines.map(({ nearExpiryTotal }) => nearExpiryTotal.times(percent).dividedBy(ONE_HUNDRED_PERCENT));
  }
}

const STRATEGY_BY_TYPE: Record<DiscountType, IDiscountStrategy> = {
  [DiscountType.NONE]: new NoDiscountStrategy(),
  [DiscountType.PERCENT]: new PercentageDiscountStrategy(),
  [DiscountType.FLAT]: new FlatDiscountStrategy(),
  [DiscountType.EXPIRY_CLEARANCE]: new ExpiryClearanceDiscountStrategy(),
};

export function getDiscountStrategy(type: DiscountType): IDiscountStrategy {
  return STRATEGY_BY_TYPE[type];
}
