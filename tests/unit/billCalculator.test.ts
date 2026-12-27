import { DiscountType } from '@prisma/client';
import { ErrorCode } from '../../src/backend/constants/errorCodes';
import { Decimal } from '../../src/backend/utils/decimal';
import { calculateBill, type BillLine } from '../../src/billing/billCalculator';

const OWNER_LIMIT = 50;

function buildLine(lineTotal: number, { taxRate = 5, nearExpiryTotal = 0 } = {}): BillLine {
  return {
    lineTotal: new Decimal(lineTotal),
    taxRate: new Decimal(taxRate),
    nearExpiryTotal: new Decimal(nearExpiryTotal),
  };
}

function calculate(lines: BillLine[], type: DiscountType, value: number, limitPercent = OWNER_LIMIT) {
  const bill = calculateBill(lines, { type, value: new Decimal(value), limitPercent });
  return {
    discountAmount: bill.discountAmount.toNumber(),
    lineDiscounts: bill.lineDiscounts.map((discount) => discount.toNumber()),
    taxableValue: bill.taxableValue.toNumber(),
    taxAmount: bill.taxAmount.toNumber(),
    total: bill.total.toNumber(),
  };
}

describe('calculateBill: GST', () => {
  it('S28: splits Rs 105 with 5% GST into Rs 100 and Rs 5 of tax', () => {
    const bill = calculate([buildLine(105)], DiscountType.NONE, 0);

    expect(bill).toMatchObject({ taxableValue: 100, taxAmount: 5, total: 105 });
  });

  it("matches the doc's example bill: Rs 180 with a 5% discount", () => {
    const bill = calculate([buildLine(180)], DiscountType.PERCENT, 5);

    expect(bill).toMatchObject({ discountAmount: 9, taxableValue: 162.86, taxAmount: 8.14, total: 171 });
  });

  it('uses the tax rate of each line', () => {
    const lines = [
      buildLine(105, { taxRate: 5 }),
      buildLine(118, { taxRate: 18 }),
      buildLine(50, { taxRate: 0 }),
    ];

    expect(calculate(lines, DiscountType.NONE, 0)).toMatchObject({ taxableValue: 250, taxAmount: 23 });
  });

  it('can always split the tax into two equal halves', () => {
    const { taxAmount } = calculate([buildLine(1.1)], DiscountType.NONE, 0);

    expect(new Decimal(taxAmount).times(100).modulo(2).toNumber()).toBe(0);
  });
});

describe('calculateBill: discounts', () => {
  it('shares a flat discount between lines without losing a paisa', () => {
    const bill = calculate([buildLine(100), buildLine(100), buildLine(100)], DiscountType.FLAT, 10);

    expect(bill.lineDiscounts).toEqual([3.33, 3.34, 3.33]);
    expect(bill.discountAmount).toBe(10);
  });

  it('gives a clearance discount only on the stock close to expiry', () => {
    const lines = [buildLine(200, { nearExpiryTotal: 50 }), buildLine(100)];

    expect(calculate(lines, DiscountType.EXPIRY_CLEARANCE, 20).lineDiscounts).toEqual([10, 0]);
  });

  it('accepts a discount exactly at the limit, even on a very small bill', () => {
    expect(calculate([buildLine(0.1)], DiscountType.PERCENT, 5, 5).discountAmount).toBe(0.01);
  });

  it.each([
    ['percent', DiscountType.PERCENT, 50],
    ['flat', DiscountType.FLAT, 5.01],
  ])('S26: refuses a %s discount above the Staff limit of 5%%', (_description, type, value) => {
    expect(() => calculate([buildLine(100)], type, value, 5)).toThrow(
      expect.objectContaining({
        code: ErrorCode.DISCOUNT_LIMIT_EXCEEDED,
        details: { limitPercent: 5, largestDiscount: 5 },
      }),
    );
  });
});

describe('calculateBill: totals', () => {
  it('refuses a bill worth less than one paisa', () => {
    expect(() => calculate([buildLine(0)], DiscountType.NONE, 0)).toThrow(
      expect.objectContaining({ code: ErrorCode.BILL_TOTAL_OUT_OF_RANGE }),
    );
  });
});
