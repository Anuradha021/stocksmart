import { z } from 'zod';
import type { PurchaseEntity } from '../repositories/purchase.repository';
import { formatCalendarDay, parseCalendarDay } from '../utils/calendarDay';
import { positiveMoneySchema, positiveQuantitySchema } from './common.dto';

const BATCH_NUMBER_MAX_LENGTH = 50;
const IDEMPOTENCY_KEY_MAX_LENGTH = 100;
const MAX_ITEMS_PER_PURCHASE = 100;

const purchaseItemSchema = z.object({
  productId: z.uuid('productId must be a valid UUID'),
  quantity: positiveQuantitySchema,
  costPrice: positiveMoneySchema,
  batchNumber: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, 'Batch number is required')
    .max(BATCH_NUMBER_MAX_LENGTH),
  // Whether a date is required depends on the product, so the purchase rules check that.
  expiryDate: z.iso
    .date('expiryDate must be a date like 2026-12-30')
    .transform(parseCalendarDay)
    .nullable()
    .default(null),
});

export const createPurchaseSchema = z.object({
  supplierId: z.uuid('supplierId must be a valid UUID'),
  items: z.array(purchaseItemSchema).min(1, 'Add at least one item').max(MAX_ITEMS_PER_PURCHASE),
  // Set to true after the user has seen the duplicate warning and still wants to save.
  confirmDuplicate: z.boolean().default(false),
  // A client sends the same key when it retries, so a retry is never saved twice.
  idempotencyKey: z.string().trim().min(1).max(IDEMPOTENCY_KEY_MAX_LENGTH).optional(),
});

export type CreatePurchaseDto = z.infer<typeof createPurchaseSchema>;
export type PurchaseItemDto = CreatePurchaseDto['items'][number];

export interface PurchaseItemResponseDto {
  productId: string;
  productName: string;
  quantity: number;
  costPrice: number;
  batchNumber: string;
  expiryDate: string | null;
  // Needed later to return or write off stock of this batch.
  batchId: string | null;
}

export interface PurchaseResponseDto {
  id: string;
  supplier: { id: string; name: string };
  purchaseDate: string;
  totalCost: number;
  createdBy: string;
  items: PurchaseItemResponseDto[];
}

export function toPurchaseResponse(purchase: PurchaseEntity): PurchaseResponseDto {
  return {
    id: purchase.id,
    supplier: { id: purchase.supplier.id, name: purchase.supplier.name },
    purchaseDate: purchase.purchaseDate.toISOString(),
    totalCost: purchase.totalCost.toNumber(),
    createdBy: purchase.createdBy.username,
    items: purchase.items.map(toPurchaseItemResponse),
  };
}

function toPurchaseItemResponse(item: PurchaseEntity['items'][number]): PurchaseItemResponseDto {
  return {
    productId: item.productId,
    productName: item.product.name,
    quantity: item.quantity.toNumber(),
    costPrice: item.costPrice.toNumber(),
    batchNumber: item.batchNumber,
    expiryDate: item.expiryDate && formatCalendarDay(item.expiryDate),
    batchId: item.batch?.id ?? null,
  };
}
