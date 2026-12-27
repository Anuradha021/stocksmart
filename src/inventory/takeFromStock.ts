import type { IStockBatchRepository, StockBatchEntity } from '../backend/repositories/stockBatch.repository';
import type { Decimal } from '../backend/utils/decimal';
import type { ExpiryWindow } from '../rules/expiry.rules';
import { allocateQuantity, createBatchSelection } from './batchSelection';
import { changeBatchQuantity } from './changeBatchQuantity';

export interface StockRequest {
  product: { id: string; name: string; tracksExpiry: boolean };
  quantity: Decimal;
  // Batches that are already locked by the current transaction.
  lockedBatches: StockBatchEntity[];
  expiryWindow: ExpiryWindow;
}

export interface TakenStock {
  batch: StockBatchEntity;
  quantity: Decimal;
}

// Takes the quantity out of the right batches (FEFO or FIFO) and reports which ones were used.
export async function takeFromStock(
  stockBatchRepository: IStockBatchRepository,
  { product, quantity, lockedBatches, expiryWindow }: StockRequest,
): Promise<TakenStock[]> {
  const productBatches = lockedBatches.filter((batch) => batch.productId === product.id);
  const sellableBatches = createBatchSelection(product).selectSellable(productBatches, expiryWindow.today);

  const takenStock: TakenStock[] = [];
  for (const allocation of allocateQuantity(product.name, sellableBatches, quantity)) {
    const { batch } = await changeBatchQuantity(stockBatchRepository, {
      batchId: allocation.batchId,
      quantityChange: allocation.quantity.negated(),
      expiryWindow,
    });
    takenStock.push({ batch, quantity: allocation.quantity });
  }
  return takenStock;
}
