import { randomUUID } from 'crypto';
import { NotFoundError } from '../../../src/backend/errors/AppError';
import type {
  ISupplierRepository,
  NewSupplierRecord,
  SupplierEntity,
  SupplierWithHistory,
} from '../../../src/backend/repositories/supplier.repository';

export class InMemorySupplierRepository implements ISupplierRepository {
  private readonly suppliersById = new Map<string, SupplierEntity>();

  async getById(id: string): Promise<SupplierEntity> {
    const supplier = this.suppliersById.get(id);
    if (!supplier) throw new NotFoundError(`Supplier with id ${id} not found`);
    return supplier;
  }

  async getByIdForUpdate(id: string): Promise<SupplierEntity> {
    return this.getById(id);
  }

  async getWithHistory(id: string): Promise<SupplierWithHistory> {
    return { ...(await this.getById(id)), purchases: [], purchaseReturns: [] };
  }

  async findAll(): Promise<SupplierEntity[]> {
    return [...this.suppliersById.values()];
  }

  async create(record: NewSupplierRecord): Promise<SupplierEntity> {
    const now = new Date();
    return this.save({
      id: randomUUID(),
      isActive: true,
      createdAt: now,
      updatedAt: now,
      ...record,
      email: record.email ?? null,
    });
  }

  async update(id: string, changes: Partial<NewSupplierRecord>): Promise<SupplierEntity> {
    return this.save({ ...(await this.getById(id)), ...changes });
  }

  async deactivate(id: string): Promise<SupplierEntity> {
    return this.save({ ...(await this.getById(id)), isActive: false });
  }

  private save(supplier: SupplierEntity): SupplierEntity {
    this.suppliersById.set(supplier.id, supplier);
    return supplier;
  }
}
