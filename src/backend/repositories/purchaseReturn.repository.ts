import type { Prisma, PurchaseReturnReason } from '@prisma/client';
import type { DatabaseClient } from '../config/database';
import type { Decimal } from '../utils/decimal';
import { toSkipAndTake, type EntityPage, type PageRequest } from './page';

const WITH_DETAILS = {
  supplier: true,
  createdBy: true,
  batch: { include: { product: true } },
} as const satisfies Prisma.PurchaseReturnInclude;

export type PurchaseReturnEntity = Prisma.PurchaseReturnGetPayload<{ include: typeof WITH_DETAILS }>;

export interface NewPurchaseReturnRecord {
  supplierId: string;
  batchId: string;
  quantity: Decimal;
  reason: PurchaseReturnReason;
  note?: string;
  returnDate: Date;
  createdById: string;
}

export interface IPurchaseReturnRepository {
  create(record: NewPurchaseReturnRecord): Promise<PurchaseReturnEntity>;
  findPage(pageRequest: PageRequest): Promise<EntityPage<PurchaseReturnEntity>>;
}

export class PrismaPurchaseReturnRepository implements IPurchaseReturnRepository {
  constructor(private readonly prisma: DatabaseClient) {}

  create(record: NewPurchaseReturnRecord): Promise<PurchaseReturnEntity> {
    return this.prisma.purchaseReturn.create({ data: record, include: WITH_DETAILS });
  }

  async findPage(pageRequest: PageRequest): Promise<EntityPage<PurchaseReturnEntity>> {
    const entries = await this.prisma.purchaseReturn.findMany({
      include: WITH_DETAILS,
      orderBy: [{ returnDate: 'desc' }, { id: 'desc' }],
      ...toSkipAndTake(pageRequest),
    });
    return { entries, totalEntries: await this.prisma.purchaseReturn.count() };
  }
}
