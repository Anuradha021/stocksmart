import { z } from 'zod';
import type { ProductUnit } from '@prisma/client';

const MAX_TOP_PRODUCTS = 50;
const DEFAULT_TOP_PRODUCTS = 5;

const periodShape = {
  from: z.iso.date('from must be a date like 2026-12-01').optional(),
  to: z.iso.date('to must be a date like 2026-12-31').optional(),
};

function isFromNotAfterTo({ from, to }: { from?: string; to?: string }): boolean {
  return !from || !to || from <= to;
}

const FROM_AFTER_TO_ERROR = { message: 'from must not be later than to', path: ['from'] };

export const reportPeriodQuerySchema = z.object(periodShape).refine(isFromNotAfterTo, FROM_AFTER_TO_ERROR);

export const salesReportQuerySchema = z
  .object({
    ...periodShape,
    productId: z.uuid('productId must be a valid UUID').optional(),
    staffId: z.uuid('staffId must be a valid UUID').optional(),
  })
  .refine(isFromNotAfterTo, FROM_AFTER_TO_ERROR);

export const topProductsQuerySchema = z
  .object({
    ...periodShape,
    limit: z.coerce.number().int().min(1).max(MAX_TOP_PRODUCTS).default(DEFAULT_TOP_PRODUCTS),
  })
  .refine(isFromNotAfterTo, FROM_AFTER_TO_ERROR);

export type ReportPeriodQueryDto = z.infer<typeof reportPeriodQuerySchema>;
export type SalesReportQueryDto = z.infer<typeof salesReportQuerySchema>;
export type TopProductsQueryDto = z.infer<typeof topProductsQuerySchema>;

export interface ReportPeriodDto {
  from: string;
  to: string;
}

interface ProductRowDto {
  productId: string;
  productName: string;
  unit: ProductUnit;
  quantitySold: number;
}

export interface SalesReportDto extends ReportPeriodDto {
  billCount: number;
  // Amounts include GST, after discounts and returns.
  salesAmount: number;
  products: (ProductRowDto & { salesAmount: number })[];
}

export interface ProfitRowDto {
  revenue: number;
  cost: number;
  profit: number;
}

export interface ProfitReportDto extends ReportPeriodDto, ProfitRowDto {
  marginPercent: number;
  products: (ProductRowDto & ProfitRowDto)[];
}

export interface GstRowDto {
  salesAmount: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  totalTax: number;
}

export interface GstSummaryDto extends ReportPeriodDto {
  rates: (GstRowDto & { taxRate: number })[];
  total: GstRowDto;
}

export interface TopProductsDto extends ReportPeriodDto {
  fastMoving: ProductRowDto[];
  slowMoving: ProductRowDto[];
}

export interface ReorderSuggestionDto {
  productId: string;
  productName: string;
  unit: ProductUnit;
  currentStock: number;
  averageDailySales: number;
  reorderPoint: number;
  orderQuantity: number;
}

export interface DeadStockDto {
  productId: string;
  productName: string;
  unit: ProductUnit;
  quantityInStock: number;
  lastSaleDate: string | null;
  daysWithoutSale: number;
}
