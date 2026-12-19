import { z } from 'zod';
import type { CategoryEntity } from '../repositories/category.repository';
import { AT_LEAST_ONE_FIELD_MESSAGE, hasAtLeastOneField, percentSchema } from './common.dto';

const CATEGORY_NAME_MAX_LENGTH = 50;

// Stored the way the doc writes them (PERSONAL_CARE), so "Personal Care" and
// "personal_care" cannot become two different categories.
export const categoryNameSchema = z
  .string()
  .trim()
  .min(1, 'Category name is required')
  .max(CATEGORY_NAME_MAX_LENGTH)
  .toUpperCase()
  .transform((name) => name.replace(/[\s-]+/g, '_'))
  .pipe(z.string().regex(/^[A-Z0-9_]+$/, 'Category name may contain only letters, numbers and underscores'));

export const createCategorySchema = z.object({
  name: categoryNameSchema,
  defaultTaxRate: percentSchema,
  tracksExpiryDefault: z.boolean(),
});

export const updateCategorySchema = createCategorySchema
  .partial()
  .refine(hasAtLeastOneField, { message: AT_LEAST_ONE_FIELD_MESSAGE });

export type CreateCategoryDto = z.infer<typeof createCategorySchema>;
export type UpdateCategoryDto = z.infer<typeof updateCategorySchema>;

export interface CategoryResponseDto {
  id: string;
  name: string;
  defaultTaxRate: number;
  tracksExpiryDefault: boolean;
}

export function toCategoryResponse(category: CategoryEntity): CategoryResponseDto {
  return {
    id: category.id,
    name: category.name,
    defaultTaxRate: category.defaultTaxRate.toNumber(),
    tracksExpiryDefault: category.tracksExpiryDefault,
  };
}
