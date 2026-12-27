import { AlertType, ProductStatus } from '@prisma/client';
import type {
  IStockBatchRepository,
  ProductWithStock,
} from '../../backend/repositories/stockBatch.repository';
import { getSellableQuantity } from '../../inventory/productStock';
import type { ExpiryWindowService } from '../../inventory/expiryWindow.service';
import { isLowStock, isOutOfStock } from '../../rules/stockLevel.rules';
import type { AlertCondition, IAlertCheck } from '../alertCheck';

// LOW_STOCK and OUT_OF_STOCK for products that are still sold.
export class StockLevelCheck implements IAlertCheck {
  readonly alertTypes = [AlertType.LOW_STOCK, AlertType.OUT_OF_STOCK];

  constructor(
    private readonly stockBatchRepository: IStockBatchRepository,
    private readonly expiryWindowService: ExpiryWindowService,
  ) {}

  findConditions(): Promise<AlertCondition[]> {
    return this.findConditionsFor();
  }

  /** Checks only these products, or all when none are given. */
  async findConditionsFor(productIds?: string[]): Promise<AlertCondition[]> {
    const { today } = await this.expiryWindowService.getCurrentWindow();
    const products = await this.stockBatchRepository.findProductsWithStock(productIds);
    return products
      .filter((product) => product.status === ProductStatus.ACTIVE)
      .flatMap((product) => toConditions(product, today));
  }
}

function toConditions(product: ProductWithStock, today: Date): AlertCondition[] {
  const quantity = getSellableQuantity(product, today);
  const base = { productId: product.id, batchId: null };
  if (isOutOfStock(quantity)) {
    return [{ ...base, type: AlertType.OUT_OF_STOCK, message: `${product.name} is out of stock` }];
  }
  if (!isLowStock(quantity, product.lowStockLimit)) return [];
  const message = `${product.name} is low on stock: ${quantity} ${product.unit} left (limit ${product.lowStockLimit})`;
  return [{ ...base, type: AlertType.LOW_STOCK, message }];
}
