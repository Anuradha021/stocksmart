import { z } from 'zod';
import { ReturnReason, type ReturnOutcome } from '@prisma/client';
import type { SaleReturnEntity } from '../repositories/saleReturn.repository';
import { noteSchema, positiveQuantitySchema } from './common.dto';

const MAX_ITEMS_PER_RETURN = 100;
const CANCELLATION_REASON_MAX_LENGTH = 300;

export const createSaleReturnSchema = z.object({
  items: z
    .array(
      z.object({
        saleItemId: z.uuid('saleItemId must be a valid UUID'),
        quantity: positiveQuantitySchema,
        reason: z.enum(ReturnReason),
      }),
    )
    .min(1, 'Add at least one item')
    .max(MAX_ITEMS_PER_RETURN),
  note: noteSchema,
});

export const cancelSaleSchema = z.object({
  reason: z.string().trim().min(1, 'A reason is required').max(CANCELLATION_REASON_MAX_LENGTH),
});

export type CreateSaleReturnDto = z.infer<typeof createSaleReturnSchema>;
export type CancelSaleDto = z.infer<typeof cancelSaleSchema>;

export interface SaleReturnResponseDto {
  id: string;
  saleId: string;
  billNumber: string;
  returnDate: string;
  returnedBy: string;
  refundAmount: number;
  note: string | null;
  items: {
    saleItemId: string;
    productName: string;
    batchNumber: string;
    qty: number;
    reason: ReturnReason;
    // RESTOCKED: back on the shelf. WRITTEN_OFF: kept out of sellable stock.
    outcome: ReturnOutcome;
  }[];
}

export function toSaleReturnResponse(saleReturn: SaleReturnEntity): SaleReturnResponseDto {
  return {
    id: saleReturn.id,
    saleId: saleReturn.saleId,
    billNumber: saleReturn.sale.billNumber,
    returnDate: saleReturn.returnDate.toISOString(),
    returnedBy: saleReturn.returnedBy.username,
    refundAmount: saleReturn.refundAmount.toNumber(),
    note: saleReturn.note,
    items: saleReturn.items.map((item) => ({
      saleItemId: item.saleItemId,
      productName: item.saleItem.product.name,
      batchNumber: item.batch.batchNumber,
      qty: item.quantity.toNumber(),
      reason: item.reason,
      outcome: item.outcome,
    })),
  };
}
