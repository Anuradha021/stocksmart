import { z } from 'zod';
import type { BatchStatus, ProductStatus, ProductUnit } from '@prisma/client';

export const productIdParamsSchema = z.object({
  productId: z.uuid('productId must be a valid UUID'),
});

export interface ProductStockResponseDto {
  productId: string;
  productCode: string;
  productName: string;
  category: string;
  unit: ProductUnit;
  status: ProductStatus;
  lowStockLimit: number;
  totalQuantity: number;
  // Expired stock is still on the shelf, but it cannot be sold.
  sellableQuantity: number;
  expiredQuantity: number;
}

export interface StockBatchResponseDto {
  id: string;
  batchNumber: string;
  quantityReceived: number;
  quantityRemaining: number;
  costPrice: number;
  expiryDate: string | null;
  receivedDate: string;
  status: BatchStatus;
}
