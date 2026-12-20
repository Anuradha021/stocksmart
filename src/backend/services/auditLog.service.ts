import type { Prisma } from '@prisma/client';
import type { AuditEntry, IAuditLogRepository } from '../repositories/auditLog.repository';
import { pickChangedFields } from '../utils/changedFields';

export interface AuditedUpdate extends Omit<AuditEntry, 'oldValue' | 'newValue' | 'details'> {
  before: Prisma.InputJsonObject;
  after: Prisma.InputJsonObject;
}

// Services that save one record write their audit trail here. Stock operations write theirs
// inside their own transaction instead (see unitOfWork.ts), in the same AuditEntry format.
export class AuditLogService {
  constructor(private readonly auditLogRepository: IAuditLogRepository) {}

  record(entry: AuditEntry): Promise<void> {
    return this.auditLogRepository.create(entry);
  }

  // Keeps only the fields that really changed, so "price 55 → 60" is not buried among
  // unchanged values. Saving a form without changes is not worth an entry.
  async recordUpdate({ before, after, ...entry }: AuditedUpdate): Promise<void> {
    const changes = pickChangedFields(before, after);
    if (Object.keys(changes.newValue).length === 0) return;
    await this.auditLogRepository.create({ ...entry, ...changes });
  }
}
