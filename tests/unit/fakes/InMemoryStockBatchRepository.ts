import { NotFoundError } from '../../../src/backend/errors/AppError';
import type {
  BatchStockUpdate,
  IStockBatchRepository,
  ProductWithStock,
  StockBatchEntity,
} from '../../../src/backend/repositories/stockBatch.repository';

// Locking and the stock queries are SQL, so the integration tests cover them, not this fake.
export class InMemoryStockBatchRepository implements IStockBatchRepository {
  private readonly batchesById: Map<string, StockBatchEntity>;

  constructor(batches: StockBatchEntity[]) {
    this.batchesById = new Map(batches.map((batch) => [batch.id, batch]));
  }

  async getByIdForUpdate(id: string): Promise<StockBatchEntity> {
    const batch = this.batchesById.get(id);
    if (!batch) throw new NotFoundError(`Stock batch with id ${id} not found`);
    return batch;
  }

  async findInStockForUpdate(productIds: string[]): Promise<StockBatchEntity[]> {
    return [...this.batchesById.values()].filter((batch) => productIds.includes(batch.productId));
  }

  async getSupplierId(_batchId: string): Promise<string> {
    return 'supplier-id';
  }

  async findByProduct(productId: string): Promise<StockBatchEntity[]> {
    return [...this.batchesById.values()].filter((batch) => batch.productId === productId);
  }

  async findProductsWithStock(): Promise<ProductWithStock[]> {
    return [];
  }

  async updateStock(id: string, update: BatchStockUpdate): Promise<StockBatchEntity> {
    const updatedBatch = { ...(await this.getByIdForUpdate(id)), ...update };
    this.batchesById.set(id, updatedBatch);
    return updatedBatch;
  }
}
