import { ProductStatus, type ProductUnit } from '@prisma/client';
import { ErrorCode } from '../backend/constants/errorCodes';
import { BusinessRuleError } from '../backend/errors/AppError';
import type { Decimal } from '../backend/utils/decimal';
import { ensureQuantityFitsUnit } from './quantity.rules';

export interface SoldProduct {
  name: string;
  status: ProductStatus;
  unit: ProductUnit;
}

export function ensureProductCanBeSold(product: SoldProduct, quantity: Decimal): void {
  if (product.status !== ProductStatus.ACTIVE) {
    throw new BusinessRuleError(
      ErrorCode.PRODUCT_INACTIVE,
      `Cannot sell "${product.name}" because this product is deactivated`,
    );
  }
  ensureQuantityFitsUnit(product, quantity);
}
