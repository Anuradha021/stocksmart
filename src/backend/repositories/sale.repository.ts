import type { DiscountType, PaymentMode, Prisma, SaleStatus } from '@prisma/client';
import type { DatabaseClient } from '../config/database';
import { NotFoundError } from '../errors/AppError';
import type { Decimal } from '../utils/decimal';
import { rejectDuplicate } from './databaseErrors';
import { toSkipAndTake, type EntityPage, type PageRequest } from './page';

const BILL_NUMBER_PREFIX = 'SS';
const BILL_NUMBER_DIGITS = 6;
// Any fixed numbers work; they only have to be different from each other.
const BILL_NUMBER_LOCK_ID = 4001;
const IDEMPOTENCY_LOCK_ID = 4002;

const WITH_DETAILS = {
  soldBy: true,
  cancelledBy: true,
  items: {
    include: { product: true, allocations: { include: { batch: true } }, returnItems: true },
    orderBy: { product: { name: 'asc' } },
  },
} as const satisfies Prisma.SaleInclude;

export type SaleEntity = Prisma.SaleGetPayload<{ include: typeof WITH_DETAILS }>;

export interface NewSaleItemRecord {
  productId: string;
  quantity: Decimal;
  unitPrice: Decimal;
  taxRate: Decimal;
  lineTotal: Decimal;
  discountAmount: Decimal;
  allocations: { batchId: string; quantity: Decimal; costPrice: Decimal }[];
}

export interface NewSaleRecord {
  billNumber: string;
  soldById: string;
  saleDate: Date;
  subtotal: Decimal;
  discountType: DiscountType;
  discountValue: Decimal;
  discountAmount: Decimal;
  taxableValue: Decimal;
  taxAmount: Decimal;
  total: Decimal;
  paymentMode: PaymentMode;
  idempotencyKey?: string;
  items: NewSaleItemRecord[];
}

export interface SaleCancellation {
  cancelledById: string;
  cancelledAt: Date;
  cancellationReason: string;
}

export interface SaleFilters {
  soldById?: string;
}

export interface ISaleRepository {
  /**
   * Returns the next number of that year, such as SS-2026-000123. Other bills wait for their number
   * until this transaction ends, so numbers never repeat and never skip.
   */
  reserveBillNumber(year: number): Promise<string>;
  create(record: NewSaleRecord): Promise<SaleEntity>;
  /**
   * null is the normal answer here: it means this submission is new. If the same submission is still
   * being saved by another request (a double click), this waits for it to finish first.
   */
  findBillNumberByIdempotencyKey(idempotencyKey: string): Promise<string | null>;
  /** Throws NotFoundError when there is no such sale. */
  getById(id: string): Promise<SaleEntity>;
  findPage(filters: SaleFilters, pageRequest: PageRequest): Promise<EntityPage<SaleEntity>>;
  /** Locks the sale until the transaction ends, so two returns of one bill wait for each other. */
  getByIdForUpdate(id: string): Promise<SaleEntity>;
  updateStatus(id: string, status: SaleStatus): Promise<void>;
  cancel(id: string, cancellation: SaleCancellation): Promise<SaleEntity>;
}

export class PrismaSaleRepository implements ISaleRepository {
  constructor(private readonly prisma: DatabaseClient) {}

  async reserveBillNumber(year: number): Promise<string> {
    await this.prisma.$executeRaw`SELECT pg_advisory_xact_lock(${BILL_NUMBER_LOCK_ID})`;
    const yearPrefix = `${BILL_NUMBER_PREFIX}-${year}-`;
    const lastSale = await this.prisma.sale.findFirst({
      where: { billNumber: { startsWith: yearPrefix } },
      orderBy: { billNumber: 'desc' },
      select: { billNumber: true },
    });
    const lastNumber = lastSale ? Number(lastSale.billNumber.slice(yearPrefix.length)) : 0;
    return yearPrefix + String(lastNumber + 1).padStart(BILL_NUMBER_DIGITS, '0');
  }

  create({ items, ...sale }: NewSaleRecord): Promise<SaleEntity> {
    return rejectDuplicate(
      this.prisma.sale.create({
        data: {
          ...sale,
          items: {
            create: items.map(({ allocations, ...item }) => ({
              ...item,
              allocations: { create: allocations },
            })),
          },
        },
        include: WITH_DETAILS,
      }),
      `A sale with the idempotency key "${sale.idempotencyKey}" is already recorded`,
    );
  }

  async findBillNumberByIdempotencyKey(idempotencyKey: string): Promise<string | null> {
    await this.prisma.$executeRaw`
      SELECT pg_advisory_xact_lock(${IDEMPOTENCY_LOCK_ID}::int, hashtext(${idempotencyKey}))`;
    const sale = await this.prisma.sale.findUnique({
      where: { idempotencyKey },
      select: { billNumber: true },
    });
    return sale?.billNumber ?? null;
  }

  async getById(id: string): Promise<SaleEntity> {
    const sale = await this.prisma.sale.findUnique({ where: { id }, include: WITH_DETAILS });
    if (!sale) throw new NotFoundError(`Sale with id ${id} not found`);
    return sale;
  }

  async getByIdForUpdate(id: string): Promise<SaleEntity> {
    await this.prisma.$queryRaw`SELECT "id" FROM "Sale" WHERE "id" = ${id}::uuid FOR UPDATE`;
    return this.getById(id);
  }

  async updateStatus(id: string, status: SaleStatus): Promise<void> {
    await this.prisma.sale.update({ where: { id }, data: { status } });
  }

  cancel(id: string, cancellation: SaleCancellation): Promise<SaleEntity> {
    return this.prisma.sale.update({
      where: { id },
      data: { ...cancellation, status: 'CANCELLED' },
      include: WITH_DETAILS,
    });
  }

  async findPage(filters: SaleFilters, pageRequest: PageRequest): Promise<EntityPage<SaleEntity>> {
    const entries = await this.prisma.sale.findMany({
      where: filters,
      include: WITH_DETAILS,
      orderBy: [{ saleDate: 'desc' }, { id: 'desc' }],
      ...toSkipAndTake(pageRequest),
    });
    return { entries, totalEntries: await this.prisma.sale.count({ where: filters }) };
  }
}
