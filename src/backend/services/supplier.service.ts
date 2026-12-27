import { AuditAction, AuditEntity } from '../constants/auditActions';
import { ErrorCode } from '../constants/errorCodes';
import { BusinessRuleError } from '../errors/AppError';
import {
  toSupplierHistoryResponse,
  toSupplierResponse,
  type CreateSupplierDto,
  type SupplierHistoryResponseDto,
  type SupplierResponseDto,
  type UpdateSupplierDto,
} from '../dto/supplier.dto';
import type { ISupplierRepository } from '../repositories/supplier.repository';
import type { AuditLogService } from './auditLog.service';

export class SupplierService {
  constructor(
    private readonly supplierRepository: ISupplierRepository,
    private readonly auditLogService: AuditLogService,
  ) {}

  async createSupplier(userId: string, newSupplier: CreateSupplierDto): Promise<SupplierResponseDto> {
    const supplier = toSupplierResponse(await this.supplierRepository.create(newSupplier));
    await this.auditLogService.record({
      userId,
      action: AuditAction.SUPPLIER_CREATED,
      entity: AuditEntity.SUPPLIER,
      entityId: supplier.id,
      newValue: { ...supplier },
    });
    return supplier;
  }

  async listSuppliers(): Promise<SupplierResponseDto[]> {
    const suppliers = await this.supplierRepository.findAll();
    return suppliers.map(toSupplierResponse);
  }

  async getSupplierHistory(supplierId: string): Promise<SupplierHistoryResponseDto> {
    return toSupplierHistoryResponse(await this.supplierRepository.getWithHistory(supplierId));
  }

  async updateSupplier(
    userId: string,
    supplierId: string,
    changes: UpdateSupplierDto,
  ): Promise<SupplierResponseDto> {
    const before = toSupplierResponse(await this.supplierRepository.getById(supplierId));
    const after = toSupplierResponse(await this.supplierRepository.update(supplierId, changes));
    await this.auditLogService.recordUpdate({
      userId,
      action: AuditAction.SUPPLIER_UPDATED,
      entity: AuditEntity.SUPPLIER,
      entityId: supplierId,
      before: { ...before },
      after: { ...after },
    });
    return after;
  }

  async deactivateSupplier(userId: string, supplierId: string): Promise<SupplierResponseDto> {
    const supplier = await this.supplierRepository.getById(supplierId);
    if (!supplier.isActive) {
      throw new BusinessRuleError(
        ErrorCode.SUPPLIER_ALREADY_INACTIVE,
        `Supplier "${supplier.name}" is already deactivated`,
      );
    }

    const deactivatedSupplier = await this.supplierRepository.deactivate(supplierId);
    await this.auditLogService.record({
      userId,
      action: AuditAction.SUPPLIER_DEACTIVATED,
      entity: AuditEntity.SUPPLIER,
      entityId: supplierId,
      oldValue: { isActive: true },
      newValue: { isActive: false },
    });
    return toSupplierResponse(deactivatedSupplier);
  }
}
