import { randomUUID } from 'crypto';
import { Prisma, ProductStatus } from '@prisma/client';
import { ConflictError, NotFoundError } from '../../../src/backend/errors/AppError';
import type { ICategoryRepository } from '../../../src/backend/repositories/category.repository';
import type {
  IProductRepository,
  NewProductRecord,
  ProductEntity,
  ProductFilters,
} from '../../../src/backend/repositories/product.repository';

export class InMemoryProductRepository implements IProductRepository {
  private readonly productsById = new Map<string, ProductEntity>();
  // A test adds a product id here to stand in for that product having been bought or sold.
  readonly productIdsWithHistory = new Set<string>();

  constructor(private readonly categoryRepository: ICategoryRepository) {}

  async getById(id: string): Promise<ProductEntity> {
    const product = this.productsById.get(id);
    if (!product) throw new NotFoundError(`Product with id ${id} not found`);
    return product;
  }

  // Filtering happens in SQL, so it is covered by the integration tests, not by this fake.
  async findMatching(_filters: ProductFilters): Promise<ProductEntity[]> {
    return [...this.productsById.values()];
  }

  async create(record: NewProductRecord): Promise<ProductEntity> {
    if ([...this.productsById.values()].some(({ productCode }) => productCode === record.productCode)) {
      throw new ConflictError(`Product code "${record.productCode}" already exists`);
    }
    const now = new Date();
    return this.save({
      id: randomUUID(),
      status: ProductStatus.ACTIVE,
      createdAt: now,
      updatedAt: now,
      ...record,
      ...toDecimals(record),
      category: await this.categoryRepository.getById(record.categoryId),
    });
  }

  async update(id: string, changes: Partial<NewProductRecord>): Promise<ProductEntity> {
    const product = { ...(await this.getById(id)), ...changes };
    return this.save({
      ...product,
      ...toDecimals(product),
      category: await this.categoryRepository.getById(product.categoryId),
    });
  }

  async deactivate(id: string): Promise<ProductEntity> {
    return this.save({ ...(await this.getById(id)), status: ProductStatus.INACTIVE });
  }

  async hasPurchasesOrSales(id: string): Promise<boolean> {
    return this.productIdsWithHistory.has(id);
  }

  private save(product: ProductEntity): ProductEntity {
    this.productsById.set(product.id, product);
    return product;
  }
}

type DecimalField = 'sellingPrice' | 'taxRate' | 'lowStockLimit' | 'safetyStock';

function toDecimals(
  values: Record<DecimalField, Prisma.Decimal | number>,
): Record<DecimalField, Prisma.Decimal> {
  return {
    sellingPrice: new Prisma.Decimal(values.sellingPrice),
    taxRate: new Prisma.Decimal(values.taxRate),
    lowStockLimit: new Prisma.Decimal(values.lowStockLimit),
    safetyStock: new Prisma.Decimal(values.safetyStock),
  };
}
