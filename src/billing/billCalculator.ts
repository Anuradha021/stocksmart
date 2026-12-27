import type { DiscountType } from '@prisma/client';
import { ErrorCode } from '../backend/constants/errorCodes';
import { BusinessRuleError } from '../backend/errors/AppError';
import { Decimal, sumDecimals } from '../backend/utils/decimal';
import { roundKeepingSum, roundMoney } from '../backend/utils/money';
import { ensureDiscountWithinLimit } from '../rules/discount.rules';
import { getDiscountStrategy, type DiscountableLine } from './discounts/discountStrategies';

const ONE_HUNDRED_PERCENT = 100;
const MAX_BILL_TOTAL = new Decimal('9999999999.99'); // Size of the total column.

export interface BillLine extends DiscountableLine {
  taxRate: Decimal;
}

export interface BillDiscount {
  type: DiscountType;
  value: Decimal;
  limitPercent: number;
}

export interface BillTotals {
  subtotal: Decimal;
  lineDiscounts: Decimal[];
  discountAmount: Decimal;
  taxableValue: Decimal;
  taxAmount: Decimal;
  total: Decimal;
}

export function calculateBill(lines: BillLine[], discount: BillDiscount): BillTotals {
  const subtotal = sumDecimals(lines.map((line) => line.lineTotal));
  ensureSubtotalInRange(subtotal);

  const strategy = getDiscountStrategy(discount.type);
  const lineDiscounts = roundKeepingSum(strategy.calculateLineDiscounts(lines, discount.value));
  const discountAmount = sumDecimals(lineDiscounts);
  ensureDiscountWithinLimit({ subtotal, discountAmount, limitPercent: discount.limitPercent });

  const total = subtotal.minus(discountAmount);
  const taxAmount = calculateTax(lines, lineDiscounts);
  return { subtotal, lineDiscounts, discountAmount, taxableValue: total.minus(taxAmount), taxAmount, total };
}

// Prices include GST, so the tax is taken out of the price: tax = price - price / (1 + rate).
// One half is rounded and then doubled, so CGST and SGST are always exactly equal.
function calculateTax(lines: BillLine[], lineDiscounts: Decimal[]): Decimal {
  const exactTaxes = lines.map(({ lineTotal, taxRate }, index) => {
    const paidAmount = lineTotal.minus(lineDiscounts[index] ?? 0);
    return paidAmount.minus(paidAmount.dividedBy(taxRate.dividedBy(ONE_HUNDRED_PERCENT).plus(1)));
  });
  return roundMoney(sumDecimals(exactTaxes).dividedBy(2)).times(2);
}

function ensureSubtotalInRange(subtotal: Decimal): void {
  if (subtotal.greaterThan(0) && subtotal.lessThanOrEqualTo(MAX_BILL_TOTAL)) return;
  throw new BusinessRuleError(
    ErrorCode.BILL_TOTAL_OUT_OF_RANGE,
    `A bill must be between Rs 0.01 and Rs ${MAX_BILL_TOTAL}, but this one is Rs ${subtotal}`,
  );
}
