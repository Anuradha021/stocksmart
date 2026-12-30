import { ProductStatus, type Prisma, type ProductUnit } from '@prisma/client';
import type { DatabaseClient } from '../config/database';
import { NotFoundError } from '../errors/AppError';
import { rejectDuplicate } from './databaseErrors';

const WITH_CATEGORY = { category: true } as const;

export type ProductEntity = Prisma.ProductGetPayload<{ include: typeof WITH_CATEGORY }>;

export interface NewProductRecord {
  productCode: string;
  name: string;
  categoryId: string;
  unit: ProductUnit;
  sellingPrice: number;
  taxRate: number;
  tracksExpiry: boolean;
  lowStockLimit: number;
  leadDays: number;
  safetyStock: number;
}

export interface ProductFilters {
  search?: string;
  category?: string;
  status?: ProductStatus;
}

export interface IProductRepository {
  /** Throws NotFoundError when there is no such product. */
  getById(id: string): Promise<ProductEntity>;
  findMatching(filters: ProductFilters): Promise<ProductEntity[]>;
  /** Throws ConflictError when the product code is already used. */
  create(record: NewProductRecord): Promise<ProductEntity>;
  /** Throws ConflictError when the new product code is already used. */
  update(id: string, changes: Partial<NewProductRecord>): Promise<ProductEntity>;
  deactivate(id: string): Promise<ProductEntity>;
  /** True once the product has been bought or sold at least once. */
  hasPurchasesOrSales(id: string): Promise<boolean>;
}

export class PrismaProductRepository implements IProductRepository {
  constructor(private readonly prisma: DatabaseClient) {}

  async getById(id: string): Promise<ProductEntity> {
    const product = await this.prisma.product.findUnique({ where: { id }, include: WITH_CATEGORY });
    if (!product) throw new NotFoundError(`Product with id ${id} not found`);
    return product;
  }

  findMatching(filters: ProductFilters): Promise<ProductEntity[]> {
    return this.prisma.product.findMany({
      where: {
        status: filters.status,
        category: filters.category ? { name: filters.category } : undefined,
        OR: filters.search ? matchesNameOrCode(filters.search) : undefined,
      },
      include: WITH_CATEGORY,
      orderBy: { name: 'asc' },
    });
  }

  create(record: NewProductRecord): Promise<ProductEntity> {
    return rejectDuplicate(
      this.prisma.product.create({ data: record, include: WITH_CATEGORY }),
      `Product code "${record.productCode}" already exists`,
    );
  }

  update(id: string, changes: Partial<NewProductRecord>): Promise<ProductEntity> {
    return rejectDuplicate(
      this.prisma.product.update({ where: { id }, data: changes, include: WITH_CATEGORY }),
      `Product code "${changes.productCode}" already exists`,
    );
  }

  deactivate(id: string): Promise<ProductEntity> {
    return this.prisma.product.update({
      where: { id },
      data: { status: ProductStatus.INACTIVE },
      include: WITH_CATEGORY,
    });
  }

  async hasPurchasesOrSales(id: string): Promise<boolean> {
    const [purchaseItem, saleItem] = await Promise.all([
      this.prisma.purchaseItem.findFirst({ where: { productId: id }, select: { id: true } }),
      this.prisma.saleItem.findFirst({ where: { productId: id }, select: { id: true } }),
    ]);
    return purchaseItem !== null || saleItem !== null;
  }
}

function matchesNameOrCode(search: string): Prisma.ProductWhereInput[] {
  const containsSearch = { contains: search, mode: 'insensitive' } as const;
  return [{ name: containsSearch }, { productCode: containsSearch }];
}
