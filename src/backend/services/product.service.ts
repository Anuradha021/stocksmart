import { ProductStatus } from '@prisma/client';
import { AuditAction, AuditEntity } from '../constants/auditActions';
import { ErrorCode } from '../constants/errorCodes';
import { SettingKey } from '../constants/settings';
import { BusinessRuleError } from '../errors/AppError';
import {
  toProductResponse,
  type CreateProductDto,
  type ListProductsQueryDto,
  type ProductResponseDto,
  type UpdateProductDto,
} from '../dto/product.dto';
import type { ICategoryRepository } from '../repositories/category.repository';
import type { IProductRepository, NewProductRecord } from '../repositories/product.repository';
import type { AuditLogService } from './auditLog.service';
import type { SettingService } from './setting.service';

export interface ProductServiceDependencies {
  productRepository: IProductRepository;
  categoryRepository: ICategoryRepository;
  settingService: SettingService;
  auditLogService: AuditLogService;
}

export class ProductService {
  constructor(private readonly dependencies: ProductServiceDependencies) {}

  async createProduct(userId: string, newProduct: CreateProductDto): Promise<ProductResponseDto> {
    const record = await this.fillInDefaults(newProduct);
    const product = toProductResponse(await this.dependencies.productRepository.create(record));
    await this.dependencies.auditLogService.record({
      userId,
      action: AuditAction.PRODUCT_CREATED,
      entity: AuditEntity.PRODUCT,
      entityId: product.id,
      newValue: { ...product },
    });
    return product;
  }

  async listProducts(filters: ListProductsQueryDto): Promise<ProductResponseDto[]> {
    const products = await this.dependencies.productRepository.findMatching(filters);
    return products.map(toProductResponse);
  }

  async getProduct(productId: string): Promise<ProductResponseDto> {
    return toProductResponse(await this.dependencies.productRepository.getById(productId));
  }

  async updateProduct(
    userId: string,
    productId: string,
    changes: UpdateProductDto,
  ): Promise<ProductResponseDto> {
    const { productRepository, auditLogService } = this.dependencies;
    const before = toProductResponse(await productRepository.getById(productId));
    await this.ensureUnitChangeAllowed(productId, before, changes);
    const recordChanges = await this.toRecordChanges(changes);
    const after = toProductResponse(await productRepository.update(productId, recordChanges));
    await auditLogService.recordUpdate({
      userId,
      action: AuditAction.PRODUCT_UPDATED,
      entity: AuditEntity.PRODUCT,
      entityId: productId,
      before: { ...before },
      after: { ...after },
    });
    return after;
  }

  // Products are never deleted: old bills and reports still refer to them.
  async deactivateProduct(userId: string, productId: string): Promise<ProductResponseDto> {
    const { productRepository, auditLogService } = this.dependencies;
    const product = await productRepository.getById(productId);
    if (product.status === ProductStatus.INACTIVE) {
      throw new BusinessRuleError(
        ErrorCode.PRODUCT_ALREADY_INACTIVE,
        `Product "${product.name}" is already deactivated`,
      );
    }

    const deactivatedProduct = await productRepository.deactivate(productId);
    await auditLogService.record({
      userId,
      action: AuditAction.PRODUCT_DEACTIVATED,
      entity: AuditEntity.PRODUCT,
      entityId: productId,
      oldValue: { status: product.status },
      newValue: { status: deactivatedProduct.status },
    });
    return toProductResponse(deactivatedProduct);
  }
  private async ensureUnitChangeAllowed(
    productId: string,
    before: ProductResponseDto,
    changes: UpdateProductDto,
  ): Promise<void> {
    if (changes.unit === undefined || changes.unit === before.unit) return;
    if (await this.dependencies.productRepository.hasPurchasesOrSales(productId)) {
      throw new BusinessRuleError(
        ErrorCode.UNIT_CHANGE_NOT_ALLOWED,
        `"${before.name}" already has purchases or sales, so its unit cannot be changed from ` +
          `${before.unit} to ${changes.unit}. Create a new product instead.`,
      );
    }
  }

  private async fillInDefaults(newProduct: CreateProductDto): Promise<NewProductRecord> {
    const { categoryRepository, settingService } = this.dependencies;
    const { category: categoryName, ...fields } = newProduct;
    const category = await categoryRepository.getByName(categoryName);
    return {
      ...fields,
      categoryId: category.id,
      taxRate: fields.taxRate ?? category.defaultTaxRate.toNumber(),
      tracksExpiry: fields.tracksExpiry ?? category.tracksExpiryDefault,
      lowStockLimit:
        fields.lowStockLimit ?? (await settingService.getNumber(SettingKey.DEFAULT_LOW_STOCK_LIMIT)),
    };
  }

  private async toRecordChanges(changes: UpdateProductDto): Promise<Partial<NewProductRecord>> {
    const { category: categoryName, ...fields } = changes;
    if (categoryName === undefined) return fields;

    const category = await this.dependencies.categoryRepository.getByName(categoryName);
    return { ...fields, categoryId: category.id };
  }
}
