import { ErrorCode } from '../backend/constants/errorCodes';
import { BusinessRuleError } from '../backend/errors/AppError';
import type { Decimal } from '../backend/utils/decimal';
import { roundMoney } from '../backend/utils/money';

const ONE_HUNDRED_PERCENT = 100;

export interface DiscountCheck {
  subtotal: Decimal;
  discountAmount: Decimal;
  limitPercent: number;
}

// Compares amounts, not percentages, so a flat discount is held to the same limit.
export function ensureDiscountWithinLimit({ subtotal, discountAmount, limitPercent }: DiscountCheck): void {
  const largestDiscount = roundMoney(subtotal.times(limitPercent).dividedBy(ONE_HUNDRED_PERCENT));
  if (discountAmount.lessThanOrEqualTo(largestDiscount)) return;
  throw new BusinessRuleError(
    ErrorCode.DISCOUNT_LIMIT_EXCEEDED,
    `A discount of Rs ${discountAmount} is more than your limit of ${limitPercent}% ` +
      `(Rs ${largestDiscount} on this bill)`,
    { limitPercent, largestDiscount: largestDiscount.toNumber() },
  );
}
