import { AuditAction, AuditEntity } from '../../src/backend/constants/auditActions';
import { AuditLogService } from '../../src/backend/services/auditLog.service';
import { InMemoryAuditLogRepository } from './fakes/InMemoryAuditLogRepository';

const PRODUCT_UPDATE = {
  userId: 'manager-id',
  action: AuditAction.PRODUCT_UPDATED,
  entity: AuditEntity.PRODUCT,
  entityId: 'product-id',
};

describe('AuditLogService.recordUpdate', () => {
  it('stores only the fields that changed', async () => {
    const auditLogRepository = new InMemoryAuditLogRepository();

    await new AuditLogService(auditLogRepository).recordUpdate({
      ...PRODUCT_UPDATE,
      before: { name: 'Milk 1L', sellingPrice: 55 },
      after: { name: 'Milk 1L', sellingPrice: 60 },
    });

    expect(auditLogRepository.entries).toEqual([
      { ...PRODUCT_UPDATE, oldValue: { sellingPrice: 55 }, newValue: { sellingPrice: 60 } },
    ]);
  });

  it('writes no entry when nothing changed', async () => {
    const auditLogRepository = new InMemoryAuditLogRepository();

    await new AuditLogService(auditLogRepository).recordUpdate({
      ...PRODUCT_UPDATE,
      before: { sellingPrice: 60 },
      after: { sellingPrice: 60 },
    });

    expect(auditLogRepository.entries).toEqual([]);
  });
});
