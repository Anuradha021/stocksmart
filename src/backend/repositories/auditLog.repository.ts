import type { Prisma, PrismaClient } from '@prisma/client';
import type { AuditAction, AuditEntity } from '../constants/auditActions';

export interface AuditEntry {
  userId: string | null;
  action: AuditAction;
  entity: AuditEntity;
  entityId?: string;
  oldValue?: Prisma.InputJsonObject;
  newValue?: Prisma.InputJsonObject;
  details?: Prisma.InputJsonObject;
}

export interface IAuditLogRepository {
  create(entry: AuditEntry): Promise<void>;
}

export class PrismaAuditLogRepository implements IAuditLogRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(entry: AuditEntry): Promise<void> {
    await this.prisma.auditLog.create({ data: entry });
  }
}
