import { ProductStatus, ProductUnit } from '@prisma/client';
import { AuditAction } from '../../src/backend/constants/auditActions';
import { ErrorCode } from '../../src/backend/constants/errorCodes';
import { SettingKey } from '../../src/backend/constants/settings';
import type { CreateProductDto } from '../../src/backend/dto/product.dto';
import { ConflictError, NotFoundError } from '../../src/backend/errors/AppError';
import { AuditLogService } from '../../src/backend/services/auditLog.service';
import { ProductService } from '../../src/backend/services/product.service';
import { buildSettingService } from './fakes/buildSettingService';
import { InMemoryAuditLogRepository } from './fakes/InMemoryAuditLogRepository';
import { InMemoryCategoryRepository } from './fakes/InMemoryCategoryRepository';
import { InMemoryProductRepository } from './fakes/InMemoryProductRepository';
import { InMemorySettingRepository } from './fakes/InMemorySettingRepository';

const MANAGER_ID = 'manager-id';
const MILK_WITHOUT_OPTIONAL_FIELDS: CreateProductDto = {
  productCode: 'MILK-1L',
  name: 'Milk 1L',
  category: 'DAIRY',
  unit: ProductUnit.PACKET,
  sellingPrice: 55,
  leadDays: 2,
  safetyStock: 15,
};

async function buildProductService() {
  const categoryRepository = new InMemoryCategoryRepository();
  const auditLogRepository = new InMemoryAuditLogRepository();
  const settingRepository = new InMemorySettingRepository();
  const productRepository = new InMemoryProductRepository(categoryRepository);
  const productService = new ProductService({
    productRepository,
    categoryRepository,
    settingService: buildSettingService(settingRepository),
    auditLogService: new AuditLogService(auditLogRepository),
  });
  await categoryRepository.create({ name: 'DAIRY', defaultTaxRate: 5, tracksExpiryDefault: true });
  await categoryRepository.create({ name: 'HOUSEHOLD', defaultTaxRate: 18, tracksExpiryDefault: false });
  return { productService, productRepository, auditLogRepository, settingRepository };
}

describe('ProductService.createProduct', () => {
  it('takes the tax rate and expiry tracking from the category when they are left out', async () => {
    const { productService } = await buildProductService();

    const product = await productService.createProduct(MANAGER_ID, MILK_WITHOUT_OPTIONAL_FIELDS);

    expect(product).toMatchObject({ category: 'DAIRY', taxRate: 5, tracksExpiry: true });
  });

  it('keeps explicit values, even zero and false, over the category defaults', async () => {
    const { productService } = await buildProductService();

    const product = await productService.createProduct(MANAGER_ID, {
      ...MILK_WITHOUT_OPTIONAL_FIELDS,
      taxRate: 0,
      tracksExpiry: false,
      lowStockLimit: 0,
    });

    expect(product).toMatchObject({ taxRate: 0, tracksExpiry: false, lowStockLimit: 0 });
  });

  it('takes the low-stock limit from the settings when it is left out', async () => {
    const { productService, settingRepository } = await buildProductService();
    settingRepository.set(SettingKey.DEFAULT_LOW_STOCK_LIMIT, '25');

    const product = await productService.createProduct(MANAGER_ID, MILK_WITHOUT_OPTIONAL_FIELDS);

    expect(product.lowStockLimit).toBe(25);
  });

  it('S8: rejects a product code that already exists', async () => {
    const { productService } = await buildProductService();
    await productService.createProduct(MANAGER_ID, MILK_WITHOUT_OPTIONAL_FIELDS);

    await expect(productService.createProduct(MANAGER_ID, MILK_WITHOUT_OPTIONAL_FIELDS)).rejects.toThrow(
      ConflictError,
    );
  });

  it('reports an unknown category as not found', async () => {
    const { productService } = await buildProductService();

    await expect(
      productService.createProduct(MANAGER_ID, { ...MILK_WITHOUT_OPTIONAL_FIELDS, category: 'TOYS' }),
    ).rejects.toThrow(NotFoundError);
  });
});

describe('ProductService.updateProduct', () => {
  it('S12: saves a new price and records the old and new price', async () => {
    const { productService, auditLogRepository } = await buildProductService();
    const product = await productService.createProduct(MANAGER_ID, MILK_WITHOUT_OPTIONAL_FIELDS);

    const updatedProduct = await productService.updateProduct(MANAGER_ID, product.id, { sellingPrice: 60 });

    expect(updatedProduct.sellingPrice).toBe(60);
    expect(auditLogRepository.entries).toContainEqual(
      expect.objectContaining({
        userId: MANAGER_ID,
        action: AuditAction.PRODUCT_UPDATED,
        entityId: product.id,
        oldValue: { sellingPrice: 55 },
        newValue: { sellingPrice: 60 },
      }),
    );
  });

  it('keeps the product tax rate when the product moves to another category', async () => {
    const { productService } = await buildProductService();
    const product = await productService.createProduct(MANAGER_ID, MILK_WITHOUT_OPTIONAL_FIELDS);

    const movedProduct = await productService.updateProduct(MANAGER_ID, product.id, {
      category: 'HOUSEHOLD',
    });

    expect(movedProduct).toMatchObject({ category: 'HOUSEHOLD', taxRate: 5 });
  });

  it('changes the unit while the product has never been bought or sold', async () => {
    const { productService } = await buildProductService();
    const product = await productService.createProduct(MANAGER_ID, MILK_WITHOUT_OPTIONAL_FIELDS);

    const updatedProduct = await productService.updateProduct(MANAGER_ID, product.id, {
      unit: ProductUnit.KG,
    });

    expect(updatedProduct.unit).toBe(ProductUnit.KG);
  });

  it('rejects a unit change once the product has purchases or sales', async () => {
    const { productService, productRepository } = await buildProductService();
    const product = await productService.createProduct(MANAGER_ID, MILK_WITHOUT_OPTIONAL_FIELDS);
    productRepository.productIdsWithHistory.add(product.id);

    const rejectedUpdate = productService.updateProduct(MANAGER_ID, product.id, { unit: ProductUnit.KG });

    await expect(rejectedUpdate).rejects.toMatchObject({ code: ErrorCode.UNIT_CHANGE_NOT_ALLOWED });
  });

  it('still updates other fields of a product that has purchases or sales', async () => {
    const { productService, productRepository } = await buildProductService();
    const product = await productService.createProduct(MANAGER_ID, MILK_WITHOUT_OPTIONAL_FIELDS);
    productRepository.productIdsWithHistory.add(product.id);

    const updatedProduct = await productService.updateProduct(MANAGER_ID, product.id, { sellingPrice: 70 });

    expect(updatedProduct).toMatchObject({ sellingPrice: 70, unit: ProductUnit.PACKET });
  });
});

describe('ProductService.deactivateProduct', () => {
  it('marks the product inactive but keeps it visible', async () => {
    const { productService } = await buildProductService();
    const product = await productService.createProduct(MANAGER_ID, MILK_WITHOUT_OPTIONAL_FIELDS);

    await productService.deactivateProduct(MANAGER_ID, product.id);

    await expect(productService.getProduct(product.id)).resolves.toMatchObject({
      status: ProductStatus.INACTIVE,
    });
  });

  it('refuses to deactivate a product twice', async () => {
    const { productService } = await buildProductService();
    const product = await productService.createProduct(MANAGER_ID, MILK_WITHOUT_OPTIONAL_FIELDS);
    await productService.deactivateProduct(MANAGER_ID, product.id);

    await expect(productService.deactivateProduct(MANAGER_ID, product.id)).rejects.toMatchObject({
      code: ErrorCode.PRODUCT_ALREADY_INACTIVE,
    });
  });
});
