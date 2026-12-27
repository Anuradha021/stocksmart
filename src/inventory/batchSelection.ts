import { ErrorCode } from '../backend/constants/errorCodes';
import { BusinessRuleError } from '../backend/errors/AppError';
import { Decimal, sumDecimals } from '../backend/utils/decimal';
import type { StockedBatch } from '../rules/batchStatus.rules';
import { isExpired } from '../rules/expiry.rules';

export interface SelectableBatch extends StockedBatch {
  id: string;
  receivedDate: Date;
}

export interface BatchAllocation {
  batchId: string;
  quantity: Decimal;
}

// Strategy pattern: each class answers "which batches may be sold, and in what order?".
export interface IBatchSelectionStrategy {
  selectSellable(batches: SelectableBatch[], today: Date): SelectableBatch[];
}

// FEFO (first expired, first out). The date is checked here, at the moment of sale, because
// the stored batch status is refreshed only once a day.
export class FefoBatchSelection implements IBatchSelectionStrategy {
  selectSellable(batches: SelectableBatch[], today: Date): SelectableBatch[] {
    return batches.filter((batch) => !isExpired(batch, today)).sort(byExpiryDate);
  }
}

// FIFO (first in, first out), for products without expiry.
export class FifoBatchSelection implements IBatchSelectionStrategy {
  selectSellable(batches: SelectableBatch[]): SelectableBatch[] {
    return [...batches].sort(byReceivedDate);
  }
}

export function createBatchSelection(product: { tracksExpiry: boolean }): IBatchSelectionStrategy {
  return product.tracksExpiry ? new FefoBatchSelection() : new FifoBatchSelection();
}

// Takes from the first batch, then the next, until the whole quantity is covered.
export function allocateQuantity(
  productName: string,
  sellableBatches: SelectableBatch[],
  quantity: Decimal,
): BatchAllocation[] {
  ensureEnoughStock(productName, sellableBatches, quantity);

  const allocations: BatchAllocation[] = [];
  let quantityStillNeeded = quantity;
  for (const batch of sellableBatches) {
    const takenQuantity = Decimal.min(batch.quantityRemaining, quantityStillNeeded);
    if (takenQuantity.greaterThan(0)) {
      allocations.push({ batchId: batch.id, quantity: takenQuantity });
    }
    quantityStillNeeded = quantityStillNeeded.minus(takenQuantity);
  }
  return allocations;
}

function ensureEnoughStock(productName: string, sellableBatches: SelectableBatch[], quantity: Decimal): void {
  const availableQuantity = sumDecimals(sellableBatches.map((batch) => batch.quantityRemaining));
  if (availableQuantity.greaterThanOrEqualTo(quantity)) return;
  throw new BusinessRuleError(
    ErrorCode.INSUFFICIENT_STOCK,
    `Only ${availableQuantity} of "${productName}" available, but ${quantity} requested`,
    { productName, availableQuantity: availableQuantity.toNumber(), requestedQuantity: quantity.toNumber() },
  );
}

function byExpiryDate(first: SelectableBatch, second: SelectableBatch): number {
  return getExpiryTime(first) - getExpiryTime(second) || byReceivedDate(first, second);
}

function byReceivedDate(first: SelectableBatch, second: SelectableBatch): number {
  return first.receivedDate.getTime() - second.receivedDate.getTime();
}

// A batch without a date (bought before the product tracked expiry) is sold last.
function getExpiryTime(batch: SelectableBatch): number {
  return batch.expiryDate?.getTime() ?? Number.MAX_SAFE_INTEGER;
}
