import { AlertType } from '@prisma/client';
import type { DeadStockService } from '../../inventory/deadStock.service';
import type { AlertCondition, IAlertCheck } from '../alertCheck';

export class DeadStockCheck implements IAlertCheck {
  readonly alertTypes = [AlertType.DEAD_STOCK];

  constructor(private readonly deadStockService: DeadStockService) {}

  async findConditions(): Promise<AlertCondition[]> {
    const deadStock = await this.deadStockService.listDeadStock();
    return deadStock.map(({ activity: { product, quantityInStock }, daysWithoutSale }) => ({
      type: AlertType.DEAD_STOCK,
      productId: product.id,
      batchId: null,
      message: `${product.name} has ${quantityInStock} ${product.unit} in stock but no sales for ${daysWithoutSale} days`,
    }));
  }
}
