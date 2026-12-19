import { z } from 'zod';
import { ProductStatus, ProductUnit } from '@prisma/client';
import type { ProductEntity } from '../repositories/product.repository';
import { categoryNameSchema } from './category.dto';
import {
  AT_LEAST_ONE_FIELD_MESSAGE,
  hasAtLeastOneField,
  leadDaysSchema,
  percentSchema,
  positiveMoneySchema,
  stockLevelSchema,
} from './common.dto';

const PRODUCT_CODE_MAX_LENGTH = 30;
const PRODUCT_NAME_MAX_LENGTH = 100;

const productFieldsSchema = z.object({
  productCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, 'Product code is required')
    .max(PRODUCT_CODE_MAX_LENGTH)
    .regex(/^[A-Z0-9._-]+$/, 'Product code may contain only letters, numbers, dots, hyphens and underscores'),
  name: z.string().trim().min(1, 'Product name is required').max(PRODUCT_NAME_MAX_LENGTH),
  category: categoryNameSchema,
  unit: z.enum(ProductUnit),
  sellingPrice: positiveMoneySchema,
  taxRate: percentSchema,
  tracksExpiry: z.boolean(),
  lowStockLimit: stockLevelSchema,
  leadDays: leadDaysSchema,
  safetyStock: stockLevelSchema,
});

// These three may be left out: the first two then come from the category,
// and the low-stock limit comes from the settings.
export const createProductSchema = productFieldsSchema.partial({
  taxRate: true,
  tracksExpiry: true,
  lowStockLimit: true,
});

export const updateProductSchema = productFieldsSchema
  .partial()
  .refine(hasAtLeastOneField, { message: AT_LEAST_ONE_FIELD_MESSAGE });

export const listProductsQuerySchema = z.object({
  search: z.string().trim().min(1).max(PRODUCT_NAME_MAX_LENGTH).optional(),
  category: categoryNameSchema.optional(),
  status: z.enum(ProductStatus).optional(),
});

export type CreateProductDto = z.infer<typeof createProductSchema>;
export type UpdateProductDto = z.infer<typeof updateProductSchema>;
export type ListProductsQueryDto = z.infer<typeof listProductsQuerySchema>;

export interface ProductResponseDto {
  id: string;
  productCode: string;
  name: string;
  category: string;
  unit: ProductUnit;
  sellingPrice: number;
  taxRate: number;
  tracksExpiry: boolean;
  lowStockLimit: number;
  leadDays: number;
  safetyStock: number;
  status: ProductStatus;
}

export function toProductResponse(product: ProductEntity): ProductResponseDto {
  return {
    id: product.id,
    productCode: product.productCode,
    name: product.name,
    category: product.category.name,
    unit: product.unit,
    sellingPrice: product.sellingPrice.toNumber(),
    taxRate: product.taxRate.toNumber(),
    tracksExpiry: product.tracksExpiry,
    lowStockLimit: product.lowStockLimit.toNumber(),
    leadDays: product.leadDays,
    safetyStock: product.safetyStock.toNumber(),
    status: product.status,
  };
}
