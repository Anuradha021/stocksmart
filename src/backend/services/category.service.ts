import { AuditAction, AuditEntity } from '../constants/auditActions';
import {
  toCategoryResponse,
  type CategoryResponseDto,
  type CreateCategoryDto,
  type UpdateCategoryDto,
} from '../dto/category.dto';
import type { ICategoryRepository } from '../repositories/category.repository';
import type { AuditLogService } from './auditLog.service';

export class CategoryService {
  constructor(
    private readonly categoryRepository: ICategoryRepository,
    private readonly auditLogService: AuditLogService,
  ) {}

  async createCategory(userId: string, newCategory: CreateCategoryDto): Promise<CategoryResponseDto> {
    const category = toCategoryResponse(await this.categoryRepository.create(newCategory));
    await this.auditLogService.record({
      userId,
      action: AuditAction.CATEGORY_CREATED,
      entity: AuditEntity.CATEGORY,
      entityId: category.id,
      newValue: { ...category },
    });
    return category;
  }

  async listCategories(): Promise<CategoryResponseDto[]> {
    const categories = await this.categoryRepository.findAll();
    return categories.map(toCategoryResponse);
  }

  // Changing the defaults affects only products added later; existing products keep their own values.
  async updateCategory(
    userId: string,
    categoryId: string,
    changes: UpdateCategoryDto,
  ): Promise<CategoryResponseDto> {
    const before = toCategoryResponse(await this.categoryRepository.getById(categoryId));
    const after = toCategoryResponse(await this.categoryRepository.update(categoryId, changes));
    await this.auditLogService.recordUpdate({
      userId,
      action: AuditAction.CATEGORY_UPDATED,
      entity: AuditEntity.CATEGORY,
      entityId: categoryId,
      before: { ...before },
      after: { ...after },
    });
    return after;
  }
}
