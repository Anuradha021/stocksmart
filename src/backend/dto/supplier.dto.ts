import { z } from 'zod';
import type { PurchaseReturnReason } from '@prisma/client';
import type { SupplierEntity, SupplierWithHistory } from '../repositories/supplier.repository';
import { AT_LEAST_ONE_FIELD_MESSAGE, hasAtLeastOneField, leadDaysSchema } from './common.dto';

const SUPPLIER_NAME_MAX_LENGTH = 100;

export const createSupplierSchema = z.object({
  name: z.string().trim().min(1, 'Supplier name is required').max(SUPPLIER_NAME_MAX_LENGTH),
  phone: z
    .string()
    .transform((phone) => phone.replace(/[\s-]/g, ''))
    .pipe(z.string().regex(/^\+?\d{10,15}$/, 'Phone must have 10 to 15 digits')),
  // null is allowed so an update can remove an email address.
  email: z.string().trim().toLowerCase().pipe(z.email('Email is not valid')).nullable().optional(),
  leadDays: leadDaysSchema,
});

export const updateSupplierSchema = createSupplierSchema
  .partial()
  .refine(hasAtLeastOneField, { message: AT_LEAST_ONE_FIELD_MESSAGE });

export type CreateSupplierDto = z.infer<typeof createSupplierSchema>;
export type UpdateSupplierDto = z.infer<typeof updateSupplierSchema>;

export interface SupplierResponseDto {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  leadDays: number;
  isActive: boolean;
}

interface PurchasedItemDto {
  productId: string;
  productName: string;
  quantity: number;
  costPrice: number;
  batchNumber: string;
}

interface SupplierPurchaseDto {
  id: string;
  purchaseDate: string;
  totalCost: number;
  items: PurchasedItemDto[];
}

interface SupplierReturnDto {
  id: string;
  returnDate: string;
  productId: string;
  productName: string;
  batchNumber: string;
  quantity: number;
  reason: PurchaseReturnReason;
}

interface PricePointDto {
  productId: string;
  productName: string;
  purchaseDate: string;
  costPrice: number;
}

export interface SupplierHistoryResponseDto {
  supplier: SupplierResponseDto;
  purchases: SupplierPurchaseDto[];
  purchaseReturns: SupplierReturnDto[];
  priceHistory: PricePointDto[];
}

export function toSupplierResponse(supplier: SupplierEntity): SupplierResponseDto {
  return {
    id: supplier.id,
    name: supplier.name,
    phone: supplier.phone,
    email: supplier.email,
    leadDays: supplier.leadDays,
    isActive: supplier.isActive,
  };
}

export function toSupplierHistoryResponse(supplier: SupplierWithHistory): SupplierHistoryResponseDto {
  const purchases = supplier.purchases.map(toSupplierPurchase);
  return {
    supplier: toSupplierResponse(supplier),
    purchases,
    purchaseReturns: supplier.purchaseReturns.map(toSupplierReturn),
    priceHistory: purchases.flatMap(toPricePoints),
  };
}

function toSupplierPurchase(purchase: SupplierWithHistory['purchases'][number]): SupplierPurchaseDto {
  return {
    id: purchase.id,
    purchaseDate: purchase.purchaseDate.toISOString(),
    totalCost: purchase.totalCost.toNumber(),
    items: purchase.items.map((item) => ({
      productId: item.productId,
      productName: item.product.name,
      quantity: item.quantity.toNumber(),
      costPrice: item.costPrice.toNumber(),
      batchNumber: item.batchNumber,
    })),
  };
}

function toSupplierReturn(purchaseReturn: SupplierWithHistory['purchaseReturns'][number]): SupplierReturnDto {
  return {
    id: purchaseReturn.id,
    returnDate: purchaseReturn.returnDate.toISOString(),
    productId: purchaseReturn.batch.productId,
    productName: purchaseReturn.batch.product.name,
    batchNumber: purchaseReturn.batch.batchNumber,
    quantity: purchaseReturn.quantity.toNumber(),
    reason: purchaseReturn.reason,
  };
}

function toPricePoints(purchase: SupplierPurchaseDto): PricePointDto[] {
  return purchase.items.map(({ productId, productName, costPrice }) => ({
    productId,
    productName,
    purchaseDate: purchase.purchaseDate,
    costPrice,
  }));
}
