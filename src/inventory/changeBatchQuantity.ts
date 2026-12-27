import { ErrorCode } from '../backend/constants/errorCodes';
import { BusinessRuleError } from '../backend/errors/AppError';
import type { IStockBatchRepository, StockBatchEntity } from '../backend/repositories/stockBatch.repository';
import type { Decimal } from '../backend/utils/decimal';
import { determineBatchStatus } from '../rules/batchStatus.rules';
import type { ExpiryWindow } from '../rules/expiry.rules';
import { ensureQuantityFitsUnit } from '../rules/quantity.rules';

export interface BatchQuantityChange {
  batchId: string;
  quantityChange: Decimal;
  expiryWindow: ExpiryWindow;
}

export interface ChangedBatch {
  previousQuantity: Decimal;
  batch: StockBatchEntity;
}

// The one place that moves a batch's quantity up or down. The batch is locked first, so two
// people changing it at the same moment cannot push it below zero. Call it in a transaction.
export async function changeBatchQuantity(
  stockBatchRepository: IStockBatchRepository,
  { batchId, quantityChange, expiryWindow }: BatchQuantityChange,
): Promise<ChangedBatch> {
  const batch = await stockBatchRepository.getByIdForUpdate(batchId);
  ensureQuantityFitsUnit(batch.product, quantityChange);
  const quantityRemaining = batch.quantityRemaining.plus(quantityChange);
  if (quantityRemaining.isNegative()) throw notEnoughInBatch(batch, quantityChange);

  const status = determineBatchStatus({ ...batch, quantityRemaining }, expiryWindow);
  return {
    previousQuantity: batch.quantityRemaining,
    batch: await stockBatchRepository.updateStock(batchId, { quantityRemaining, status }),
  };
}

function notEnoughInBatch(batch: StockBatchEntity, quantityChange: Decimal): BusinessRuleError {
  const requestedQuantity = quantityChange.abs();
  return new BusinessRuleError(
    ErrorCode.INSUFFICIENT_STOCK,
    `Cannot remove ${requestedQuantity} from batch "${batch.batchNumber}" of "${batch.product.name}": ` +
      `only ${batch.quantityRemaining} left`,
    {
      availableQuantity: batch.quantityRemaining.toNumber(),
      requestedQuantity: requestedQuantity.toNumber(),
    },
  );
}
