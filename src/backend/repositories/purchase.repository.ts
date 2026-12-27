import type { BatchStatus, Prisma } from '@prisma/client';
import type { DatabaseClient } from '../config/database';
import { NotFoundError } from '../errors/AppError';
import type { Decimal } from '../utils/decimal';
import { rejectDuplicate } from './databaseErrors';
import { toSkipAndTake, type EntityPage, type PageRequest } from './page';

const WITH_DETAILS = {
  supplier: true,
  createdBy: true,
  items: { include: { product: true, batch: true }, orderBy: { product: { name: 'asc' } } },
} as const satisfies Prisma.PurchaseInclude;

export type PurchaseEntity = Prisma.PurchaseGetPayload<{ include: typeof WITH_DETAILS }>;

export interface NewPurchaseItemRecord {
  productId: string;
  quantity: Decimal;
  costPrice: Decimal;
  batchNumber: string;
  expiryDate: Date | null;
  batchStatus: BatchStatus;
}

export interface NewPurchaseRecord {
  supplierId: string;
  createdById: string;
  purchaseDate: Date;
  totalCost: Decimal;
  idempotencyKey?: string;
  items: NewPurchaseItemRecord[];
}

export interface PurchaseMatch {
  supplierId: string;
  recordedSince: Date;
  items: Pick<NewPurchaseItemRecord, 'productId' | 'quantity' | 'batchNumber'>[];
}

export interface IPurchaseRepository {
  /** Saves the purchase, its items and one stock batch per item. */
  create(record: NewPurchaseRecord): Promise<PurchaseEntity>;
  /** Recent purchases from the supplier that contain at least one of the same items, newest first. */
  findWithSameItems(match: PurchaseMatch): Promise<PurchaseEntity[]>;
  /** Throws NotFoundError when there is no such purchase. */
  getById(id: string): Promise<PurchaseEntity>;
  findPage(pageRequest: PageRequest): Promise<EntityPage<PurchaseEntity>>;
}

export class PrismaPurchaseRepository implements IPurchaseRepository {
  constructor(private readonly prisma: DatabaseClient) {}

  create({ items, ...purchase }: NewPurchaseRecord): Promise<PurchaseEntity> {
    return rejectDuplicate(
      this.prisma.purchase.create({
        data: {
          ...purchase,
          items: { create: items.map((item) => toItemWithBatch(item, purchase.purchaseDate)) },
        },
        include: WITH_DETAILS,
      }),
      `A purchase with the idempotency key "${purchase.idempotencyKey}" is already recorded`,
    );
  }

  findWithSameItems({ supplierId, recordedSince, items }: PurchaseMatch): Promise<PurchaseEntity[]> {
    return this.prisma.purchase.findMany({
      where: { supplierId, purchaseDate: { gte: recordedSince }, items: { some: { OR: items } } },
      include: WITH_DETAILS,
      orderBy: { purchaseDate: 'desc' },
    });
  }

  async getById(id: string): Promise<PurchaseEntity> {
    const purchase = await this.prisma.purchase.findUnique({ where: { id }, include: WITH_DETAILS });
    if (!purchase) throw new NotFoundError(`Purchase with id ${id} not found`);
    return purchase;
  }

  async findPage(pageRequest: PageRequest): Promise<EntityPage<PurchaseEntity>> {
    const entries = await this.prisma.purchase.findMany({
      include: WITH_DETAILS,
      orderBy: [{ purchaseDate: 'desc' }, { id: 'desc' }],
      ...toSkipAndTake(pageRequest),
    });
    return { entries, totalEntries: await this.prisma.purchase.count() };
  }
}

function toItemWithBatch(
  { batchStatus, ...item }: NewPurchaseItemRecord,
  receivedDate: Date,
): Prisma.PurchaseItemUncheckedCreateWithoutPurchaseInput {
  return {
    ...item,
    batch: {
      create: {
        productId: item.productId,
        batchNumber: item.batchNumber,
        quantityReceived: item.quantity,
        quantityRemaining: item.quantity,
        costPrice: item.costPrice,
        expiryDate: item.expiryDate,
        receivedDate,
        status: batchStatus,
      },
    },
  };
}
