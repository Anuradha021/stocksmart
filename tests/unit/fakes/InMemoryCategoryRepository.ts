import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { ConflictError, NotFoundError } from '../../../src/backend/errors/AppError';
import type {
  CategoryEntity,
  ICategoryRepository,
  NewCategoryRecord,
} from '../../../src/backend/repositories/category.repository';

export class InMemoryCategoryRepository implements ICategoryRepository {
  private readonly categoriesById = new Map<string, CategoryEntity>();

  async getById(id: string): Promise<CategoryEntity> {
    const category = this.categoriesById.get(id);
    if (!category) throw new NotFoundError(`Category with id ${id} not found`);
    return category;
  }

  async getByName(name: string): Promise<CategoryEntity> {
    const category = [...this.categoriesById.values()].find((candidate) => candidate.name === name);
    if (!category) throw new NotFoundError(`Category "${name}" not found`);
    return category;
  }

  async findAll(): Promise<CategoryEntity[]> {
    return [...this.categoriesById.values()];
  }

  async create(record: NewCategoryRecord): Promise<CategoryEntity> {
    if ((await this.findAll()).some((category) => category.name === record.name)) {
      throw new ConflictError(`Category "${record.name}" already exists`);
    }
    const now = new Date();
    return this.save({
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      ...record,
      defaultTaxRate: new Prisma.Decimal(record.defaultTaxRate),
    });
  }

  async update(id: string, changes: Partial<NewCategoryRecord>): Promise<CategoryEntity> {
    const category = await this.getById(id);
    const defaultTaxRate = new Prisma.Decimal(changes.defaultTaxRate ?? category.defaultTaxRate);
    return this.save({ ...category, ...changes, defaultTaxRate });
  }

  private save(category: CategoryEntity): CategoryEntity {
    this.categoriesById.set(category.id, category);
    return category;
  }
}
