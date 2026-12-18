import type { AuditEntry, IAuditLogRepository } from '../repositories/auditLog.repository';

// Every module records important actions through this one service, so the
// "who did what, and when" trail has a single format and a single place to change.
export class AuditLogService {
  constructor(private readonly auditLogRepository: IAuditLogRepository) {}

  record(entry: AuditEntry): Promise<void> {
    return this.auditLogRepository.create(entry);
  }
}
