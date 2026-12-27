import type { IStockBatchRepository } from '../backend/repositories/stockBatch.repository';
import { determineBatchStatus } from '../rules/batchStatus.rules';
import type { ExpiryWindowService } from './expiryWindow.service';

// Stored batch statuses only change when stock moves; this brings them up to date with the calendar
// (a batch becomes NEAR_EXPIRY or EXPIRED just because a day passed).
export class BatchStatusService {
  constructor(
    private readonly stockBatchRepository: IStockBatchRepository,
    private readonly expiryWindowService: ExpiryWindowService,
  ) {}

  /** Returns how many batches changed status. */
  async refreshStatuses(): Promise<number> {
    const expiryWindow = await this.expiryWindowService.getCurrentWindow();
    const products = await this.stockBatchRepository.findProductsWithStock();
    const changes = products.flatMap((product) =>
      product.batches
        .map((batch) => ({ batch, status: determineBatchStatus({ ...batch, product }, expiryWindow) }))
        .filter(({ batch, status }) => batch.status !== status),
    );
    for (const { batch, status } of changes) {
      await this.stockBatchRepository.updateStock(batch.id, {
        quantityRemaining: batch.quantityRemaining,
        status,
      });
    }
    return changes.length;
  }
}
