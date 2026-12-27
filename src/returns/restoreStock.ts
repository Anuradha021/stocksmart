import type { IStockBatchRepository } from '../backend/repositories/stockBatch.repository';
import type { Decimal } from '../backend/utils/decimal';
import { changeBatchQuantity } from '../inventory/changeBatchQuantity';
import type { ExpiryWindow } from '../rules/expiry.rules';

export interface StockToRestore {
  batchId: string;
  quantity: Decimal;
}

// Batches are changed in id order, the same order a sale locks them in, so a return and
// a sale can never end up waiting for each other.
export async function restoreStock(
  stockBatchRepository: IStockBatchRepository,
  stockToRestore: StockToRestore[],
  expiryWindow: ExpiryWindow,
): Promise<void> {
  const inLockOrder = [...stockToRestore].sort((first, second) => compareIds(first.batchId, second.batchId));
  for (const { batchId, quantity } of inLockOrder) {
    await changeBatchQuantity(stockBatchRepository, { batchId, quantityChange: quantity, expiryWindow });
  }
}

function compareIds(first: string, second: string): number {
  if (first === second) return 0;
  return first < second ? -1 : 1;
}
