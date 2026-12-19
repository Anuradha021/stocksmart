import type { RequestHandler } from 'express';
import type { SearchAuditLogsQueryDto } from '../dto/auditLog.dto';
import type { AuditLogSearchService } from '../services/auditLogSearch.service';
import { getValidatedQuery } from '../middleware/validate';

export class AuditLogController {
  constructor(private readonly auditLogSearchService: AuditLogSearchService) {}

  searchAuditLogs: RequestHandler = async (_req, res) => {
    const query = getValidatedQuery<SearchAuditLogsQueryDto>(res);
    res.status(200).json(await this.auditLogSearchService.search(query));
  };
}
