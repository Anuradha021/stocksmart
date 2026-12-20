import { z } from 'zod';
import { AdjustmentReason } from '@prisma/client';
import type { StockAdjustmentEntity } from '../repositories/stockAdjustment.repository';
import { noteSchema, quantityChangeSchema } from './common.dto';

export const createStockAdjustmentSchema = z.object({
  batchId: z.uuid('batchId must be a valid UUID'),
  // Negative removes stock, positive adds it: -3 writes off three units.
  quantityChange: quantityChangeSchema,
  reason: z.enum(AdjustmentReason),
  note: noteSchema,
});

export type CreateStockAdjustmentDto = z.infer<typeof createStockAdjustmentSchema>;

export interface StockAdjustmentResponseDto {
  id: string;
  batchId: string;
  batchNumber: string;
  productId: string;
  productName: string;
  quantityChange: number;
  reason: AdjustmentReason;
  note: string | null;
  adjustedBy: string;
  adjustedAt: string;
}

export function toStockAdjustmentResponse(adjustment: StockAdjustmentEntity): StockAdjustmentResponseDto {
  return {
    id: adjustment.id,
    batchId: adjustment.batchId,
    batchNumber: adjustment.batch.batchNumber,
    productId: adjustment.batch.productId,
    productName: adjustment.batch.product.name,
    quantityChange: adjustment.quantityChange.toNumber(),
    reason: adjustment.reason,
    note: adjustment.note,
    adjustedBy: adjustment.adjustedBy.username,
    adjustedAt: adjustment.adjustedAt.toISOString(),
  };
}
