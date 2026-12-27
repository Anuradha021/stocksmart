import { AuditAction } from '../../src/backend/constants/auditActions';
import { ConflictError, NotFoundError } from '../../src/backend/errors/AppError';
import { AuditLogService } from '../../src/backend/services/auditLog.service';
import { CategoryService } from '../../src/backend/services/category.service';
import { InMemoryAuditLogRepository } from './fakes/InMemoryAuditLogRepository';
import { InMemoryCategoryRepository } from './fakes/InMemoryCategoryRepository';

const MANAGER_ID = 'manager-id';
const DAIRY = { name: 'DAIRY', defaultTaxRate: 5, tracksExpiryDefault: true };

function buildCategoryService() {
  const auditLogRepository = new InMemoryAuditLogRepository();
  const categoryService = new CategoryService(
    new InMemoryCategoryRepository(),
    new AuditLogService(auditLogRepository),
  );
  return { categoryService, auditLogRepository };
}

describe('CategoryService', () => {
  it('adds a category to the list', async () => {
    const { categoryService } = buildCategoryService();

    const category = await categoryService.createCategory(MANAGER_ID, DAIRY);

    await expect(categoryService.listCategories()).resolves.toEqual([{ id: category.id, ...DAIRY }]);
  });

  it('rejects a name that already exists', async () => {
    const { categoryService } = buildCategoryService();
    await categoryService.createCategory(MANAGER_ID, DAIRY);

    await expect(categoryService.createCategory(MANAGER_ID, DAIRY)).rejects.toThrow(ConflictError);
  });

  it('records the old and new tax rate of an update', async () => {
    const { categoryService, auditLogRepository } = buildCategoryService();
    const category = await categoryService.createCategory(MANAGER_ID, DAIRY);

    await categoryService.updateCategory(MANAGER_ID, category.id, { defaultTaxRate: 12 });

    expect(auditLogRepository.entries).toContainEqual(
      expect.objectContaining({
        action: AuditAction.CATEGORY_UPDATED,
        oldValue: { defaultTaxRate: 5 },
        newValue: { defaultTaxRate: 12 },
      }),
    );
  });

  it('reports an unknown category as not found', async () => {
    const { categoryService } = buildCategoryService();

    await expect(
      categoryService.updateCategory(MANAGER_ID, 'unknown-id', { defaultTaxRate: 12 }),
    ).rejects.toThrow(NotFoundError);
  });
});
