import { ProductStatus, type ProductUnit } from '@prisma/client';
import { ErrorCode } from '../backend/constants/errorCodes';
import { BusinessRuleError } from '../backend/errors/AppError';
import type { Decimal } from '../backend/utils/decimal';
import { ensureQuantityFitsUnit } from './quantity.rules';

export interface PurchasedProduct {
  name: string;
  status: ProductStatus;
  unit: ProductUnit;
  tracksExpiry: boolean;
}

export interface PurchasedItem {
  product: PurchasedProduct;
  quantity: Decimal;
  expiryDate: Date | null;
}

export function ensureSupplierIsActive(supplier: { name: string; isActive: boolean }): void {
  if (supplier.isActive) return;
  throw new BusinessRuleError(
    ErrorCode.SUPPLIER_INACTIVE,
    `Cannot purchase from "${supplier.name}" because this supplier is deactivated`,
  );
}

export function ensureItemCanBePurchased(item: PurchasedItem, today: Date): void {
  ensureProductIsActive(item.product);
  ensureQuantityFitsUnit(item.product, item.quantity);
  ensureExpiryDateIsValid(item, today);
}

function ensureProductIsActive(product: PurchasedProduct): void {
  if (product.status === ProductStatus.ACTIVE) return;
  throw new BusinessRuleError(
    ErrorCode.PRODUCT_INACTIVE,
    `Cannot purchase "${product.name}" because this product is deactivated`,
  );
}

function ensureExpiryDateIsValid({ product, expiryDate }: PurchasedItem, today: Date): void {
  if (!product.tracksExpiry) return;
  if (expiryDate === null) {
    throw new BusinessRuleError(
      ErrorCode.EXPIRY_DATE_REQUIRED,
      `"${product.name}" tracks expiry, so its expiry date is required`,
    );
  }
  if (expiryDate <= today) {
    throw new BusinessRuleError(
      ErrorCode.EXPIRY_DATE_NOT_IN_FUTURE,
      `The expiry date of "${product.name}" must be in the future`,
    );
  }
}
