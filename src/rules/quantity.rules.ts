import { ProductUnit } from '@prisma/client';
import { ErrorCode } from '../backend/constants/errorCodes';
import { BusinessRuleError } from '../backend/errors/AppError';
import type { Decimal } from '../backend/utils/decimal';

const UNITS_WITH_FRACTIONS: ProductUnit[] = [ProductUnit.KG, ProductUnit.LITRE];

export function ensureQuantityFitsUnit(
  product: { name: string; unit: ProductUnit },
  quantity: Decimal,
): void {
  if (quantity.isInteger() || UNITS_WITH_FRACTIONS.includes(product.unit)) return;
  throw new BusinessRuleError(
    ErrorCode.FRACTIONAL_QUANTITY_NOT_ALLOWED,
    `"${product.name}" is counted in ${product.unit}, so the quantity ${quantity} must be a whole number`,
  );
}
