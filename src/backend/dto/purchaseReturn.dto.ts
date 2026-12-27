import { z } from 'zod';
import { PurchaseReturnReason } from '@prisma/client';
import type { PurchaseReturnEntity } from '../repositories/purchaseReturn.repository';
import { noteSchema, positiveQuantitySchema } from './common.dto';

// The supplier is not asked for: it is always the one the batch was bought from.
export const createPurchaseReturnSchema = z.object({
  batchId: z.uuid('batchId must be a valid UUID'),
  quantity: positiveQuantitySchema,
  reason: z.enum(PurchaseReturnReason),
  note: noteSchema,
});

export type CreatePurchaseReturnDto = z.infer<typeof createPurchaseReturnSchema>;

export interface PurchaseReturnResponseDto {
  id: string;
  supplier: { id: string; name: string };
  batchId: string;
  batchNumber: string;
  productId: string;
  productName: string;
  quantity: number;
  reason: PurchaseReturnReason;
  note: string | null;
  returnDate: string;
  createdBy: string;
}

export function toPurchaseReturnResponse(purchaseReturn: PurchaseReturnEntity): PurchaseReturnResponseDto {
  return {
    id: purchaseReturn.id,
    supplier: { id: purchaseReturn.supplier.id, name: purchaseReturn.supplier.name },
    batchId: purchaseReturn.batchId,
    batchNumber: purchaseReturn.batch.batchNumber,
    productId: purchaseReturn.batch.productId,
    productName: purchaseReturn.batch.product.name,
    quantity: purchaseReturn.quantity.toNumber(),
    reason: purchaseReturn.reason,
    note: purchaseReturn.note,
    returnDate: purchaseReturn.returnDate.toISOString(),
    createdBy: purchaseReturn.createdBy.username,
  };
}
