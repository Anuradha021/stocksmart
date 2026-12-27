import { AlertType } from '@prisma/client';
import type { ReorderService } from '../../inventory/reorder.service';
import type { AlertCondition, IAlertCheck } from '../alertCheck';

export class ReorderCheck implements IAlertCheck {
  readonly alertTypes = [AlertType.REORDER_SUGGESTION];

  constructor(private readonly reorderService: ReorderService) {}

  async findConditions(): Promise<AlertCondition[]> {
    const suggestions = await this.reorderService.listSuggestions();
    return suggestions.map(({ activity: { product }, currentStock, reorderPoint, orderQuantity }) => ({
      type: AlertType.REORDER_SUGGESTION,
      productId: product.id,
      batchId: null,
      message:
        `Reorder ${product.name}: order ${orderQuantity} ${product.unit} ` +
        `(stock ${currentStock}, reorder point ${reorderPoint.toDecimalPlaces(2)})`,
    }));
  }
}
