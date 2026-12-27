import { SaleStatus, type ReturnReason } from '@prisma/client';
import { ErrorCode } from '../backend/constants/errorCodes';
import { BusinessRuleError, NotFoundError } from '../backend/errors/AppError';
import type { SaleEntity } from '../backend/repositories/sale.repository';
import type { NewSaleReturnItemRecord } from '../backend/repositories/saleReturn.repository';
import { Decimal, sumDecimals } from '../backend/utils/decimal';
import { roundMoney } from '../backend/utils/money';
import { ensureQuantityFitsUnit } from '../rules/quantity.rules';
import { decideReturnOutcome } from '../rules/return.rules';
import { ReturnedQuantities } from './returnedQuantities';

type SaleItemEntity = SaleEntity['items'][number];
type AllocationEntity = SaleItemEntity['allocations'][number];

export interface RequestedReturn {
  saleItemId: string;
  quantity: Decimal;
  reason: ReturnReason;
}

export interface ReturnPlan {
  items: NewSaleReturnItemRecord[];
  refundAmount: Decimal;
  saleStatusAfterReturn: SaleStatus;
}

// Works out, without changing anything, which batch each returned unit goes back to,
// what happens to it, and how much money the customer gets back.
export function planReturn(sale: SaleEntity, requestedReturns: RequestedReturn[], today: Date): ReturnPlan {
  const returnedQuantities = new ReturnedQuantities(sale.items);
  const plannedItems: NewSaleReturnItemRecord[] = [];
  const refunds: Decimal[] = [];

  for (const requested of requestedReturns) {
    const item = findSaleItem(sale, requested.saleItemId);
    const returnedBefore = returnedQuantities.fromItem(item);
    ensureQuantityCanBeReturned(item, returnedBefore, requested.quantity);
    refunds.push(calculateRefund(item, returnedBefore, requested.quantity));
    plannedItems.push(...splitOverBatches(item, requested, { returnedQuantities, today }));
  }

  return {
    items: plannedItems,
    refundAmount: sumDecimals(refunds),
    saleStatusAfterReturn: decideSaleStatus(sale.items, returnedQuantities),
  };
}

function findSaleItem(sale: SaleEntity, saleItemId: string): SaleItemEntity {
  const item = sale.items.find(({ id }) => id === saleItemId);
  if (!item) throw new NotFoundError(`Bill ${sale.billNumber} has no item with id ${saleItemId}`);
  return item;
}

function ensureQuantityCanBeReturned(item: SaleItemEntity, returnedBefore: Decimal, quantity: Decimal): void {
  ensureQuantityFitsUnit(item.product, quantity);
  const returnableQuantity = item.quantity.minus(returnedBefore);
  if (quantity.lessThanOrEqualTo(returnableQuantity)) return;
  throw new BusinessRuleError(
    ErrorCode.RETURN_QUANTITY_TOO_LARGE,
    `Only ${returnableQuantity} of "${item.product.name}" can still be returned, but ${quantity} requested`,
    { returnableQuantity: returnableQuantity.toNumber(), requestedQuantity: quantity.toNumber() },
  );
}

// Uses what the customer actually paid for the line (price and discount on the bill). The rounded
// running total is used, so returning a line in several parts refunds exactly what was paid.
function calculateRefund(item: SaleItemEntity, returnedBefore: Decimal, quantity: Decimal): Decimal {
  const paidForLine = item.lineTotal.minus(item.discountAmount);
  const refundedBefore = roundMoney(paidForLine.times(returnedBefore).dividedBy(item.quantity));
  const refundedAfter = roundMoney(paidForLine.times(returnedBefore.plus(quantity)).dividedBy(item.quantity));
  return refundedAfter.minus(refundedBefore);
}

interface SplitContext {
  returnedQuantities: ReturnedQuantities;
  today: Date;
}

// Units go back to the batches they came from, the last-sold batch first, which is usually the
// one that expires latest and is most likely to be sold again.
function splitOverBatches(
  item: SaleItemEntity,
  requested: RequestedReturn,
  { returnedQuantities, today }: SplitContext,
): NewSaleReturnItemRecord[] {
  const plannedItems: NewSaleReturnItemRecord[] = [];
  let quantityLeft = requested.quantity;
  for (const allocation of inReverseSellingOrder(item.allocations)) {
    const stillReturnable = allocation.quantity.minus(
      returnedQuantities.fromBatch(item.id, allocation.batchId),
    );
    const quantity = Decimal.min(stillReturnable, quantityLeft);
    if (quantity.lessThanOrEqualTo(0)) continue;

    const batch = { expiryDate: allocation.batch.expiryDate, product: item.product };
    const outcome = decideReturnOutcome(requested.reason, batch, today);
    plannedItems.push({
      saleItemId: item.id,
      batchId: allocation.batchId,
      quantity,
      reason: requested.reason,
      outcome,
    });
    returnedQuantities.add(item.id, allocation.batchId, quantity);
    quantityLeft = quantityLeft.minus(quantity);
  }
  return plannedItems;
}

function inReverseSellingOrder(allocations: AllocationEntity[]): AllocationEntity[] {
  const timeOf = (date: Date | null) => date?.getTime() ?? 0;
  return [...allocations].sort(
    (first, second) =>
      timeOf(second.batch.expiryDate) - timeOf(first.batch.expiryDate) ||
      timeOf(second.batch.receivedDate) - timeOf(first.batch.receivedDate),
  );
}

function decideSaleStatus(items: SaleItemEntity[], returnedQuantities: ReturnedQuantities): SaleStatus {
  const isFullyReturned = items.every((item) => returnedQuantities.fromItem(item).equals(item.quantity));
  return isFullyReturned ? SaleStatus.RETURNED : SaleStatus.PARTIALLY_RETURNED;
}
