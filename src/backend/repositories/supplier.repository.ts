import type { Prisma, Supplier } from '@prisma/client';
import type { DatabaseClient } from '../config/database';
import { NotFoundError } from '../errors/AppError';

export type SupplierEntity = Supplier;

const WITH_HISTORY = {
  purchases: {
    orderBy: { purchaseDate: 'desc' },
    include: { items: { include: { product: true } } },
  },
  purchaseReturns: {
    orderBy: { returnDate: 'desc' },
    include: { batch: { include: { product: true } } },
  },
} as const satisfies Prisma.SupplierInclude;

export type SupplierWithHistory = Prisma.SupplierGetPayload<{ include: typeof WITH_HISTORY }>;

export interface NewSupplierRecord {
  name: string;
  phone: string;
  email?: string | null;
  leadDays: number;
}

export interface ISupplierRepository {
  /** Throws NotFoundError when there is no such supplier. */
  getById(id: string): Promise<SupplierEntity>;
  /** Makes other transactions that lock the same supplier wait; only useful inside a transaction. */
  getByIdForUpdate(id: string): Promise<SupplierEntity>;
  /** Throws NotFoundError when there is no such supplier. */
  getWithHistory(id: string): Promise<SupplierWithHistory>;
  findAll(): Promise<SupplierEntity[]>;
  create(record: NewSupplierRecord): Promise<SupplierEntity>;
  update(id: string, changes: Partial<NewSupplierRecord>): Promise<SupplierEntity>;
  deactivate(id: string): Promise<SupplierEntity>;
}

export class PrismaSupplierRepository implements ISupplierRepository {
  constructor(private readonly prisma: DatabaseClient) {}

  async getById(id: string): Promise<SupplierEntity> {
    const supplier = await this.prisma.supplier.findUnique({ where: { id } });
    if (!supplier) throw supplierNotFound(id);
    return supplier;
  }

  async getByIdForUpdate(id: string): Promise<SupplierEntity> {
    await this.prisma.$queryRaw`SELECT "id" FROM "Supplier" WHERE "id" = ${id}::uuid FOR UPDATE`;
    return this.getById(id);
  }

  async getWithHistory(id: string): Promise<SupplierWithHistory> {
    const supplier = await this.prisma.supplier.findUnique({ where: { id }, include: WITH_HISTORY });
    if (!supplier) throw supplierNotFound(id);
    return supplier;
  }

  findAll(): Promise<SupplierEntity[]> {
    return this.prisma.supplier.findMany({ orderBy: { name: 'asc' } });
  }

  create(record: NewSupplierRecord): Promise<SupplierEntity> {
    return this.prisma.supplier.create({ data: record });
  }

  update(id: string, changes: Partial<NewSupplierRecord>): Promise<SupplierEntity> {
    return this.prisma.supplier.update({ where: { id }, data: changes });
  }

  deactivate(id: string): Promise<SupplierEntity> {
    return this.prisma.supplier.update({ where: { id }, data: { isActive: false } });
  }
}

function supplierNotFound(id: string): NotFoundError {
  return new NotFoundError(`Supplier with id ${id} not found`);
}
