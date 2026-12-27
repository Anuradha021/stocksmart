import { BatchStatus } from '@prisma/client';
import type { Decimal } from '../backend/utils/decimal';
import { isExpired, isNearExpiry, type ExpiryWindow, type PerishableBatch } from './expiry.rules';

export interface StockedBatch extends PerishableBatch {
  quantityRemaining: Decimal;
}

export function determineBatchStatus(batch: StockedBatch, expiryWindow: ExpiryWindow): BatchStatus {
  if (batch.quantityRemaining.isZero()) return BatchStatus.DEPLETED;
  if (isExpired(batch, expiryWindow.today)) return BatchStatus.EXPIRED;
  if (isNearExpiry(batch, expiryWindow)) return BatchStatus.NEAR_EXPIRY;
  return BatchStatus.ACTIVE;
}
