import type { Prisma, PrismaClient } from '@prisma/client';
import type { DatabaseClient } from '../config/database';
import type { AuditAction, AuditEntity } from '../constants/auditActions';
import type { DayRange } from '../utils/dayRange';

const WITH_USER = { user: { select: { id: true, username: true } } } as const;

export type AuditLogEntity = Prisma.AuditLogGetPayload<{ include: typeof WITH_USER }>;

export interface AuditEntry {
  userId: string | null;
  action: AuditAction;
  entity: AuditEntity;
  entityId?: string;
  oldValue?: Prisma.InputJsonObject;
  newValue?: Prisma.InputJsonObject;
  details?: Prisma.InputJsonObject;
}

export interface AuditLogCriteria {
  userId?: string;
  entity?: AuditEntity;
  entityId?: string;
  period: DayRange;
  page: number;
  pageSize: number;
}

export interface AuditLogPage {
  entries: AuditLogEntity[];
  totalEntries: number;
}

export interface IAuditLogRepository {
  create(entry: AuditEntry): Promise<void>;
}

// Separate from IAuditLogRepository because the many services that write audit
// entries never need to search them.
export interface IAuditLogSearchRepository {
  search(criteria: AuditLogCriteria): Promise<AuditLogPage>;
}

export class PrismaAuditLogRepository implements IAuditLogRepository {
  constructor(private readonly prisma: DatabaseClient) {}

  async create(entry: AuditEntry): Promise<void> {
    await this.prisma.auditLog.create({ data: entry });
  }
}

export class PrismaAuditLogSearchRepository implements IAuditLogSearchRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async search(criteria: AuditLogCriteria): Promise<AuditLogPage> {
    const where = toWhereClause(criteria);
    const [entries, totalEntries] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        include: WITH_USER,
        // The id breaks ties, so entries with the same timestamp never repeat across pages.
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (criteria.page - 1) * criteria.pageSize,
        take: criteria.pageSize,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { entries, totalEntries };
  }
}

function toWhereClause(criteria: AuditLogCriteria): Prisma.AuditLogWhereInput {
  return {
    userId: criteria.userId,
    entity: criteria.entity,
    entityId: criteria.entityId,
    createdAt: { gte: criteria.period.startsAt, lt: criteria.period.endsBefore },
  };
}
