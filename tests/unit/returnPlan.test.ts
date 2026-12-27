import { ReturnOutcome, ReturnReason, SaleStatus } from '@prisma/client';
import { ErrorCode } from '../../src/backend/constants/errorCodes';
import { NotFoundError } from '../../src/backend/errors/AppError';
import { parseCalendarDay } from '../../src/backend/utils/calendarDay';
import { Decimal } from '../../src/backend/utils/decimal';
import { planReturn } from '../../src/returns/returnPlan';
import { buildMilkSale } from '../helpers/saleEntities';

const TODAY = parseCalendarDay('2026-12-20');
const FRESH = '2026-12-28';
const EXPIRED_YESTERDAY = '2026-12-19';

function returnMilk(
  sale: ReturnType<typeof buildMilkSale>,
  quantity: number,
  reason: ReturnReason = ReturnReason.NOT_NEEDED,
) {
  const plan = planReturn(sale, [{ saleItemId: 'line-1', quantity: new Decimal(quantity), reason }], TODAY);
  return {
    items: plan.items.map((item) => ({
      batchId: item.batchId,
      quantity: item.quantity.toNumber(),
      outcome: item.outcome,
    })),
    refundAmount: plan.refundAmount.toNumber(),
    saleStatus: plan.saleStatusAfterReturn,
  };
}

describe('planReturn: where returned units go', () => {
  it('S33: puts a sellable item back into its original batch', () => {
    const sale = buildMilkSale({ soldBatches: [{ batchId: 'A', quantity: 3, expiresOn: FRESH }] });

    expect(returnMilk(sale, 1).items).toEqual([
      { batchId: 'A', quantity: 1, outcome: ReturnOutcome.RESTOCKED },
    ]);
  });

  it('S34: writes off an item whose batch has expired', () => {
    const sale = buildMilkSale({
      soldBatches: [{ batchId: 'A', quantity: 3, expiresOn: EXPIRED_YESTERDAY }],
    });

    expect(returnMilk(sale, 1).items[0]?.outcome).toBe(ReturnOutcome.WRITTEN_OFF);
  });

  it.each([ReturnReason.DAMAGED, ReturnReason.EXPIRED])('writes off an item returned as %s', (reason) => {
    const sale = buildMilkSale({ soldBatches: [{ batchId: 'A', quantity: 3, expiresOn: FRESH }] });

    expect(returnMilk(sale, 1, reason).items[0]?.outcome).toBe(ReturnOutcome.WRITTEN_OFF);
  });

  it('returns to the batch that expires latest first, then to the next', () => {
    const sale = buildMilkSale({
      soldBatches: [
        { batchId: 'A', quantity: 5, expiresOn: '2026-12-22' },
        { batchId: 'B', quantity: 3, expiresOn: FRESH },
      ],
    });

    expect(returnMilk(sale, 4).items).toEqual([
      { batchId: 'B', quantity: 3, outcome: ReturnOutcome.RESTOCKED },
      { batchId: 'A', quantity: 1, outcome: ReturnOutcome.RESTOCKED },
    ]);
  });

  it('skips the part of a batch that an earlier return already took back', () => {
    const sale = buildMilkSale({
      soldBatches: [
        { batchId: 'A', quantity: 5, expiresOn: '2026-12-22' },
        { batchId: 'B', quantity: 3, expiresOn: FRESH },
      ],
      returned: [{ batchId: 'B', quantity: 3 }],
    });

    expect(returnMilk(sale, 1).items).toEqual([
      { batchId: 'A', quantity: 1, outcome: ReturnOutcome.RESTOCKED },
    ]);
  });
});

describe('planReturn: quantities and refunds', () => {
  it('S35: rejects more than was sold minus earlier returns', () => {
    const sale = buildMilkSale({
      soldBatches: [{ batchId: 'A', quantity: 3, expiresOn: FRESH }],
      returned: [{ batchId: 'A', quantity: 2 }],
    });

    expect(() => returnMilk(sale, 2)).toThrow(
      expect.objectContaining({
        code: ErrorCode.RETURN_QUANTITY_TOO_LARGE,
        details: { returnableQuantity: 1, requestedQuantity: 2 },
      }),
    );
  });

  it('S37: refunds the price and discount on the bill', () => {
    const sale = buildMilkSale({
      soldBatches: [{ batchId: 'A', quantity: 3, expiresOn: FRESH }],
      lineDiscount: 9,
    });

    expect(returnMilk(sale, 1).refundAmount).toBe(57);
  });

  it('refunds exactly what was paid when a line is returned in three parts', () => {
    const sale = buildMilkSale({
      soldBatches: [{ batchId: 'A', quantity: 3, expiresOn: FRESH }],
      unitPrice: 33.33,
      lineDiscount: 0.01,
    });
    const afterFirstReturn = buildMilkSale({
      soldBatches: [{ batchId: 'A', quantity: 3, expiresOn: FRESH }],
      unitPrice: 33.33,
      lineDiscount: 0.01,
      returned: [{ batchId: 'A', quantity: 1 }],
    });
    const afterSecondReturn = buildMilkSale({
      soldBatches: [{ batchId: 'A', quantity: 3, expiresOn: FRESH }],
      unitPrice: 33.33,
      lineDiscount: 0.01,
      returned: [{ batchId: 'A', quantity: 2 }],
    });

    const refunds = [sale, afterFirstReturn, afterSecondReturn].map(
      (bill) => returnMilk(bill, 1).refundAmount,
    );

    expect(refunds).toEqual([33.33, 33.32, 33.33]);
    expect(refunds.reduce((total, refund) => total + refund, 0)).toBeCloseTo(99.98, 2);
  });

  it('marks the bill PARTIALLY_RETURNED, then RETURNED', () => {
    const sale = buildMilkSale({ soldBatches: [{ batchId: 'A', quantity: 3, expiresOn: FRESH }] });

    expect([returnMilk(sale, 1).saleStatus, returnMilk(sale, 3).saleStatus]).toEqual([
      SaleStatus.PARTIALLY_RETURNED,
      SaleStatus.RETURNED,
    ]);
  });

  it('rejects half a packet', () => {
    const sale = buildMilkSale({ soldBatches: [{ batchId: 'A', quantity: 3, expiresOn: FRESH }] });

    expect(() => returnMilk(sale, 0.5)).toThrow(
      expect.objectContaining({ code: ErrorCode.FRACTIONAL_QUANTITY_NOT_ALLOWED }),
    );
  });

  it('reports an item that is not on the bill as not found', () => {
    const sale = buildMilkSale({
      saleItemId: 'other-line',
      soldBatches: [{ batchId: 'A', quantity: 3, expiresOn: FRESH }],
    });

    expect(() => returnMilk(sale, 1)).toThrow(NotFoundError);
  });
});
