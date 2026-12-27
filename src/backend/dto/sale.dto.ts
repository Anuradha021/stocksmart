import { z } from 'zod';
import { DiscountType, PaymentMode, type ProductUnit, type SaleStatus } from '@prisma/client';
import type { SaleEntity } from '../repositories/sale.repository';
import { sumDecimals } from '../utils/decimal';
import {
  idempotencyKeySchema,
  percentSchema,
  positiveMoneySchema,
  positiveQuantitySchema,
} from './common.dto';

const MAX_ITEMS_PER_SALE = 100;

const discountPercentSchema = percentSchema.positive('Must be greater than zero');

const discountSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal(DiscountType.NONE), value: z.literal(0).default(0) }),
  z.object({ type: z.literal(DiscountType.PERCENT), value: discountPercentSchema }),
  z.object({ type: z.literal(DiscountType.FLAT), value: positiveMoneySchema }),
  z.object({ type: z.literal(DiscountType.EXPIRY_CLEARANCE), value: discountPercentSchema }),
]);

export const createSaleSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.uuid('productId must be a valid UUID'),
        quantity: positiveQuantitySchema,
      }),
    )
    .min(1, 'Add at least one item')
    .max(MAX_ITEMS_PER_SALE),
  discount: discountSchema.default({ type: DiscountType.NONE, value: 0 }),
  paymentMode: z.enum(PaymentMode),
  idempotencyKey: idempotencyKeySchema,
});

export type CreateSaleDto = z.infer<typeof createSaleSchema>;

export interface SaleItemResponseDto {
  // Needed later to return this item.
  saleItemId: string;
  productId: string;
  name: string;
  unit: ProductUnit;
  qty: number;
  unitPrice: number;
  taxRate: number;
  lineTotal: number;
  discountAmount: number;
  returnedQty: number;
  batches: { batchNumber: string; qty: number }[];
}

export interface SaleResponseDto {
  id: string;
  billNumber: string;
  saleDate: string;
  soldBy: string;
  items: SaleItemResponseDto[];
  subtotal: number;
  discount: { type: DiscountType; value: number };
  discountAmount: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  total: number;
  paymentMode: PaymentMode;
  status: SaleStatus;
  cancellation: { by: string; at: string; reason: string } | null;
}

// Cost prices are left out on purpose: Staff can read bills but must not see the shop's profit.
export function toSaleResponse(sale: SaleEntity): SaleResponseDto {
  const halfOfTax = sale.taxAmount.dividedBy(2).toNumber();
  return {
    id: sale.id,
    billNumber: sale.billNumber,
    saleDate: sale.saleDate.toISOString(),
    soldBy: sale.soldBy.username,
    items: sale.items.map(toSaleItemResponse),
    subtotal: sale.subtotal.toNumber(),
    discount: { type: sale.discountType, value: sale.discountValue.toNumber() },
    discountAmount: sale.discountAmount.toNumber(),
    taxableValue: sale.taxableValue.toNumber(),
    cgst: halfOfTax,
    sgst: halfOfTax,
    total: sale.total.toNumber(),
    paymentMode: sale.paymentMode,
    status: sale.status,
    cancellation: toCancellationResponse(sale),
  };
}

function toSaleItemResponse(item: SaleEntity['items'][number]): SaleItemResponseDto {
  return {
    saleItemId: item.id,
    productId: item.productId,
    name: item.product.name,
    unit: item.product.unit,
    qty: item.quantity.toNumber(),
    unitPrice: item.unitPrice.toNumber(),
    taxRate: item.taxRate.toNumber(),
    lineTotal: item.lineTotal.toNumber(),
    discountAmount: item.discountAmount.toNumber(),
    returnedQty: sumDecimals(item.returnItems.map(({ quantity }) => quantity)).toNumber(),
    batches: item.allocations.map(({ batch, quantity }) => ({
      batchNumber: batch.batchNumber,
      qty: quantity.toNumber(),
    })),
  };
}

function toCancellationResponse(sale: SaleEntity): SaleResponseDto['cancellation'] {
  if (!sale.cancelledBy || !sale.cancelledAt || !sale.cancellationReason) return null;
  return {
    by: sale.cancelledBy.username,
    at: sale.cancelledAt.toISOString(),
    reason: sale.cancellationReason,
  };
}
