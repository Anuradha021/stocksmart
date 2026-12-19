import {
  toAuditLogResponse,
  type AuditLogPageResponseDto,
  type SearchAuditLogsQueryDto,
} from '../dto/auditLog.dto';
import type { IAuditLogSearchRepository } from '../repositories/auditLog.repository';
import { toDayRange } from '../utils/dayRange';

export class AuditLogSearchService {
  constructor(private readonly auditLogSearchRepository: IAuditLogSearchRepository) {}

  async search({ from, to, ...query }: SearchAuditLogsQueryDto): Promise<AuditLogPageResponseDto> {
    const { entries, totalEntries } = await this.auditLogSearchRepository.search({
      ...query,
      period: toDayRange({ from, to }),
    });
    return {
      entries: entries.map(toAuditLogResponse),
      page: query.page,
      pageSize: query.pageSize,
      totalEntries,
    };
  }
}
