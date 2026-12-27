import type { Decimal } from '../backend/utils/decimal';

export function isOutOfStock(sellableQuantity: Decimal): boolean {
  return sellableQuantity.lessThanOrEqualTo(0);
}

// The doc says "falls to or below" the limit, so a product exactly at its limit is already low.
export function isLowStock(sellableQuantity: Decimal, lowStockLimit: Decimal): boolean {
  return !isOutOfStock(sellableQuantity) && sellableQuantity.lessThanOrEqualTo(lowStockLimit);
}
