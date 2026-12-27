import type { Category, PrismaClient } from '@prisma/client';
import { NotFoundError } from '../errors/AppError';
import { rejectDuplicate } from './databaseErrors';

export type CategoryEntity = Category;

export interface NewCategoryRecord {
  name: string;
  defaultTaxRate: number;
  tracksExpiryDefault: boolean;
}

export interface ICategoryRepository {
  /** Throws NotFoundError when there is no such category. */
  getById(id: string): Promise<CategoryEntity>;
  /** Throws NotFoundError when there is no such category. */
  getByName(name: string): Promise<CategoryEntity>;
  findAll(): Promise<CategoryEntity[]>;
  /** Throws ConflictError when the name is already used. */
  create(record: NewCategoryRecord): Promise<CategoryEntity>;
  /** Throws ConflictError when the new name is already used. */
  update(id: string, changes: Partial<NewCategoryRecord>): Promise<CategoryEntity>;
}

export class PrismaCategoryRepository implements ICategoryRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getById(id: string): Promise<CategoryEntity> {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) throw new NotFoundError(`Category with id ${id} not found`);
    return category;
  }

  async getByName(name: string): Promise<CategoryEntity> {
    const category = await this.prisma.category.findUnique({ where: { name } });
    if (!category) throw new NotFoundError(`Category "${name}" not found`);
    return category;
  }

  findAll(): Promise<CategoryEntity[]> {
    return this.prisma.category.findMany({ orderBy: { name: 'asc' } });
  }

  create(record: NewCategoryRecord): Promise<CategoryEntity> {
    return rejectDuplicate(
      this.prisma.category.create({ data: record }),
      `Category "${record.name}" already exists`,
    );
  }

  update(id: string, changes: Partial<NewCategoryRecord>): Promise<CategoryEntity> {
    return rejectDuplicate(
      this.prisma.category.update({ where: { id }, data: changes }),
      `Category "${changes.name}" already exists`,
    );
  }
}
