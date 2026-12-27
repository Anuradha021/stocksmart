import { AuditAction } from '../../src/backend/constants/auditActions';
import { ErrorCode } from '../../src/backend/constants/errorCodes';
import { NotFoundError } from '../../src/backend/errors/AppError';
import { AuditLogService } from '../../src/backend/services/auditLog.service';
import { SupplierService } from '../../src/backend/services/supplier.service';
import { InMemoryAuditLogRepository } from './fakes/InMemoryAuditLogRepository';
import { InMemorySupplierRepository } from './fakes/InMemorySupplierRepository';

const MANAGER_ID = 'manager-id';
const FRESH_DAIRY = { name: 'Fresh Dairy', phone: '9876543210', leadDays: 2 };

function buildSupplierService() {
  const auditLogRepository = new InMemoryAuditLogRepository();
  const supplierService = new SupplierService(
    new InMemorySupplierRepository(),
    new AuditLogService(auditLogRepository),
  );
  return { supplierService, auditLogRepository };
}

describe('SupplierService', () => {
  it('creates an active supplier; the email is optional', async () => {
    const { supplierService } = buildSupplierService();

    const supplier = await supplierService.createSupplier(MANAGER_ID, FRESH_DAIRY);

    expect(supplier).toMatchObject({ ...FRESH_DAIRY, email: null, isActive: true });
  });

  it('records the old and new values of an update', async () => {
    const { supplierService, auditLogRepository } = buildSupplierService();
    const supplier = await supplierService.createSupplier(MANAGER_ID, FRESH_DAIRY);

    await supplierService.updateSupplier(MANAGER_ID, supplier.id, { leadDays: 4 });

    expect(auditLogRepository.entries).toContainEqual(
      expect.objectContaining({
        action: AuditAction.SUPPLIER_UPDATED,
        oldValue: { leadDays: 2 },
        newValue: { leadDays: 4 },
      }),
    );
  });

  it('refuses to deactivate a supplier twice', async () => {
    const { supplierService } = buildSupplierService();
    const supplier = await supplierService.createSupplier(MANAGER_ID, FRESH_DAIRY);
    await supplierService.deactivateSupplier(MANAGER_ID, supplier.id);

    await expect(supplierService.deactivateSupplier(MANAGER_ID, supplier.id)).rejects.toMatchObject({
      code: ErrorCode.SUPPLIER_ALREADY_INACTIVE,
    });
  });

  it('reports the history of an unknown supplier as not found', async () => {
    const { supplierService } = buildSupplierService();

    await expect(supplierService.getSupplierHistory('unknown-id')).rejects.toThrow(NotFoundError);
  });
});
