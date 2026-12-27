import type { Prisma, ReturnOutcome, ReturnReason } from '@prisma/client';
import type { DatabaseClient } from '../config/database';
import type { Decimal } from '../utils/decimal';

const WITH_DETAILS = {
  sale: { select: { billNumber: true } },
  returnedBy: true,
  items: { include: { batch: true, saleItem: { include: { product: true } } } },
} as const satisfies Prisma.SaleReturnInclude;

export type SaleReturnEntity = Prisma.SaleReturnGetPayload<{ include: typeof WITH_DETAILS }>;

export interface NewSaleReturnItemRecord {
  saleItemId: string;
  batchId: string;
  quantity: Decimal;
  reason: ReturnReason;
  outcome: ReturnOutcome;
}

export interface NewSaleReturnRecord {
  saleId: string;
  returnedById: string;
  returnDate: Date;
  refundAmount: Decimal;
  note?: string;
  items: NewSaleReturnItemRecord[];
}

export interface ISaleReturnRepository {
  create(record: NewSaleReturnRecord): Promise<SaleReturnEntity>;
  /** Oldest first; an empty list when the bill has no returns. */
  findBySale(saleId: string): Promise<SaleReturnEntity[]>;
}

export class PrismaSaleReturnRepository implements ISaleReturnRepository {
  constructor(private readonly prisma: DatabaseClient) {}

  create({ items, ...saleReturn }: NewSaleReturnRecord): Promise<SaleReturnEntity> {
    return this.prisma.saleReturn.create({
      data: { ...saleReturn, items: { create: items } },
      include: WITH_DETAILS,
    });
  }

  findBySale(saleId: string): Promise<SaleReturnEntity[]> {
    return this.prisma.saleReturn.findMany({
      where: { saleId },
      include: WITH_DETAILS,
      orderBy: { returnDate: 'asc' },
    });
  }
}
