import { AlertType } from '@prisma/client';
import type {
  IStockBatchRepository,
  ProductWithStock,
} from '../../backend/repositories/stockBatch.repository';
import { formatCalendarDay } from '../../backend/utils/calendarDay';
import type { ExpiryWindowService } from '../../inventory/expiryWindow.service';
import { isExpired, isNearExpiry, type ExpiryWindow } from '../../rules/expiry.rules';
import type { AlertCondition, IAlertCheck } from '../alertCheck';

type StockBatch = ProductWithStock['batches'][number];

// NEAR_EXPIRY and EXPIRED for batches that still hold stock. Products without expiry never appear.
export class ExpiryCheck implements IAlertCheck {
  readonly alertTypes = [AlertType.NEAR_EXPIRY, AlertType.EXPIRED];

  constructor(
    private readonly stockBatchRepository: IStockBatchRepository,
    private readonly expiryWindowService: ExpiryWindowService,
  ) {}

  async findConditions(): Promise<AlertCondition[]> {
    const expiryWindow = await this.expiryWindowService.getCurrentWindow();
    const products = await this.stockBatchRepository.findProductsWithStock();
    return products.flatMap((product) =>
      product.batches.flatMap((batch) => toConditions(product, batch, expiryWindow)),
    );
  }
}

function toConditions(product: ProductWithStock, batch: StockBatch, window: ExpiryWindow): AlertCondition[] {
  const perishableBatch = { ...batch, product };
  const description = `${product.name} batch ${batch.batchNumber} (${batch.quantityRemaining} ${product.unit})`;
  const expiryDay = batch.expiryDate && formatCalendarDay(batch.expiryDate);
  const base = { productId: product.id, batchId: batch.id };

  if (isExpired(perishableBatch, window.today)) {
    const message = `${description} expired on ${expiryDay}; write it off or return it to the supplier`;
    return [{ ...base, type: AlertType.EXPIRED, message }];
  }
  if (isNearExpiry(perishableBatch, window)) {
    return [{ ...base, type: AlertType.NEAR_EXPIRY, message: `${description} expires on ${expiryDay}` }];
  }
  return [];
}
