import type { BatchStatus, Prisma } from '@prisma/client';
import type { DatabaseClient } from '../config/database';
import { NotFoundError } from '../errors/AppError';
import type { Decimal } from '../utils/decimal';

const WITH_PRODUCT = { product: true } as const;
const WITH_STOCK = {
  category: true,
  batches: { where: { quantityRemaining: { gt: 0 } } },
} as const satisfies Prisma.ProductInclude;

export type StockBatchEntity = Prisma.StockBatchGetPayload<{ include: typeof WITH_PRODUCT }>;
export type ProductWithStock = Prisma.ProductGetPayload<{ include: typeof WITH_STOCK }>;

export interface BatchStockUpdate {
  quantityRemaining: Decimal;
  status: BatchStatus;
}

export interface IStockBatchRepository {
  /** Locks the batch until the transaction ends. Throws NotFoundError when it does not exist. */
  getByIdForUpdate(id: string): Promise<StockBatchEntity>;
  /**
   * Locks every batch of these products that still holds stock, so two cashiers cannot both sell
   * the last units. Batches are locked in id order, so two bills never wait for each other in a circle.
   */
  findInStockForUpdate(productIds: string[]): Promise<StockBatchEntity[]>;
  /** The supplier this batch was bought from. Throws NotFoundError when the batch does not exist. */
  getSupplierId(batchId: string): Promise<string>;
  /** In selling order: earliest expiry first, then oldest received. */
  findByProduct(productId: string): Promise<StockBatchEntity[]>;
  /** Every product (or only these), including inactive ones, with its batches that still hold stock. */
  findProductsWithStock(productIds?: string[]): Promise<ProductWithStock[]>;
  updateStock(id: string, update: BatchStockUpdate): Promise<StockBatchEntity>;
}

export class PrismaStockBatchRepository implements IStockBatchRepository {
  constructor(private readonly prisma: DatabaseClient) {}

  async getByIdForUpdate(id: string): Promise<StockBatchEntity> {
    await this.prisma.$queryRaw`SELECT "id" FROM "StockBatch" WHERE "id" = ${id}::uuid FOR UPDATE`;
    const batch = await this.prisma.stockBatch.findUnique({ where: { id }, include: WITH_PRODUCT });
    if (!batch) throw batchNotFound(id);
    return batch;
  }

  async findInStockForUpdate(productIds: string[]): Promise<StockBatchEntity[]> {
    await this.prisma.$queryRaw`
      SELECT "id" FROM "StockBatch"
      WHERE "productId" = ANY(${productIds}::uuid[]) AND "quantityRemaining" > 0
      ORDER BY "id" FOR UPDATE`;
    return this.prisma.stockBatch.findMany({
      where: { productId: { in: productIds }, quantityRemaining: { gt: 0 } },
      include: WITH_PRODUCT,
    });
  }

  async getSupplierId(batchId: string): Promise<string> {
    const batch = await this.prisma.stockBatch.findUnique({
      where: { id: batchId },
      select: { purchaseItem: { select: { purchase: { select: { supplierId: true } } } } },
    });
    if (!batch) throw batchNotFound(batchId);
    return batch.purchaseItem.purchase.supplierId;
  }

  findByProduct(productId: string): Promise<StockBatchEntity[]> {
    return this.prisma.stockBatch.findMany({
      where: { productId },
      include: WITH_PRODUCT,
      orderBy: [{ expiryDate: { sort: 'asc', nulls: 'last' } }, { receivedDate: 'asc' }],
    });
  }

  findProductsWithStock(productIds?: string[]): Promise<ProductWithStock[]> {
    return this.prisma.product.findMany({
      where: productIds && { id: { in: productIds } },
      include: WITH_STOCK,
      orderBy: { name: 'asc' },
    });
  }

  updateStock(id: string, update: BatchStockUpdate): Promise<StockBatchEntity> {
    return this.prisma.stockBatch.update({ where: { id }, data: update, include: WITH_PRODUCT });
  }
}

function batchNotFound(id: string): NotFoundError {
  return new NotFoundError(`Stock batch with id ${id} not found`);
}
