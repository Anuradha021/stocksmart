import type { DiscountType } from '@prisma/client';
import { ErrorCode } from '../backend/constants/errorCodes';
import { BusinessRuleError } from '../backend/errors/AppError';
import { Decimal, sumDecimals } from '../backend/utils/decimal';
import { roundKeepingSum } from '../backend/utils/money';
import { ensureDiscountWithinLimit } from '../rules/discount.rules';
import { getDiscountStrategy, type DiscountableLine } from './discounts/discountStrategies';
import { calculateIncludedTax, roundTaxForEqualSplit } from './gst';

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

function calculateTax(lines: BillLine[], lineDiscounts: Decimal[]): Decimal {
  const exactTaxes = lines.map(({ lineTotal, taxRate }, index) =>
    calculateIncludedTax(lineTotal.minus(lineDiscounts[index] ?? 0), taxRate),
  );
  return roundTaxForEqualSplit(exactTaxes);
}

function ensureSubtotalInRange(subtotal: Decimal): void {
  if (subtotal.greaterThan(0) && subtotal.lessThanOrEqualTo(MAX_BILL_TOTAL)) return;
  throw new BusinessRuleError(
    ErrorCode.BILL_TOTAL_OUT_OF_RANGE,
    `A bill must be between Rs 0.01 and Rs ${MAX_BILL_TOTAL}, but this one is Rs ${subtotal}`,
  );
}
