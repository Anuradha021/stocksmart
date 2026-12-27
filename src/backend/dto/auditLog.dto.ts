import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { AuditEntity } from '../constants/auditActions';
import type { AuditLogEntity } from '../repositories/auditLog.repository';

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;
const MAX_PAGE = 10_000;

export const searchAuditLogsQuerySchema = z
  .object({
    userId: z.uuid('userId must be a valid UUID').optional(),
    entity: z.enum(AuditEntity).optional(),
    entityId: z.string().min(1).optional(),
    from: z.iso.date('from must be a date like 2026-12-18').optional(),
    to: z.iso.date('to must be a date like 2026-12-18').optional(),
    page: z.coerce.number().int().min(1).max(MAX_PAGE).default(1),
    pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    message: 'from must not be later than to',
    path: ['from'],
  });

export type SearchAuditLogsQueryDto = z.infer<typeof searchAuditLogsQuerySchema>;

export interface AuditLogResponseDto {
  id: string;
  // null when nobody was identified, e.g. a login attempt with an unknown username.
  user: { id: string; username: string } | null;
  action: string;
  entity: string;
  entityId: string | null;
  oldValue: Prisma.JsonValue;
  newValue: Prisma.JsonValue;
  details: Prisma.JsonValue;
  createdAt: string;
}

export interface AuditLogPageResponseDto {
  entries: AuditLogResponseDto[];
  page: number;
  pageSize: number;
  totalEntries: number;
}

export function toAuditLogResponse(auditLog: AuditLogEntity): AuditLogResponseDto {
  return {
    id: auditLog.id,
    user: auditLog.user,
    action: auditLog.action,
    entity: auditLog.entity,
    entityId: auditLog.entityId,
    oldValue: auditLog.oldValue,
    newValue: auditLog.newValue,
    details: auditLog.details,
    createdAt: auditLog.createdAt.toISOString(),
  };
}
