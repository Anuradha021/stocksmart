import type { AuditEntry, IAuditLogRepository } from '../../../src/backend/repositories/auditLog.repository';

export class InMemoryAuditLogRepository implements IAuditLogRepository {
  readonly entries: AuditEntry[] = [];

  async create(entry: AuditEntry): Promise<void> {
    this.entries.push(entry);
  }

  actions(): string[] {
    return this.entries.map((entry) => entry.action);
  }
}
