import type { AdjustmentReason, Prisma } from '@prisma/client';
import type { DatabaseClient } from '../config/database';
import type { Decimal } from '../utils/decimal';
import { toSkipAndTake, type EntityPage, type PageRequest } from './page';

const WITH_DETAILS = {
  adjustedBy: true,
  batch: { include: { product: true } },
} as const satisfies Prisma.StockAdjustmentInclude;

export type StockAdjustmentEntity = Prisma.StockAdjustmentGetPayload<{ include: typeof WITH_DETAILS }>;

export interface NewStockAdjustmentRecord {
  batchId: string;
  quantityChange: Decimal;
  reason: AdjustmentReason;
  note?: string;
  adjustedById: string;
  adjustedAt: Date;
}

export interface IStockAdjustmentRepository {
  create(record: NewStockAdjustmentRecord): Promise<StockAdjustmentEntity>;
  findPage(pageRequest: PageRequest): Promise<EntityPage<StockAdjustmentEntity>>;
}

export class PrismaStockAdjustmentRepository implements IStockAdjustmentRepository {
  constructor(private readonly prisma: DatabaseClient) {}

  create(record: NewStockAdjustmentRecord): Promise<StockAdjustmentEntity> {
    return this.prisma.stockAdjustment.create({ data: record, include: WITH_DETAILS });
  }

  async findPage(pageRequest: PageRequest): Promise<EntityPage<StockAdjustmentEntity>> {
    const entries = await this.prisma.stockAdjustment.findMany({
      include: WITH_DETAILS,
      orderBy: [{ adjustedAt: 'desc' }, { id: 'desc' }],
      ...toSkipAndTake(pageRequest),
    });
    return { entries, totalEntries: await this.prisma.stockAdjustment.count() };
  }
}
