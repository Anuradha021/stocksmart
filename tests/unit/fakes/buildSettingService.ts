import { AuditLogService } from '../../../src/backend/services/auditLog.service';
import { SettingService } from '../../../src/backend/services/setting.service';
import { InMemoryAuditLogRepository } from './InMemoryAuditLogRepository';
import { InMemorySettingRepository } from './InMemorySettingRepository';

export function buildSettingService(settingRepository = new InMemorySettingRepository()): SettingService {
  return new SettingService(settingRepository, new AuditLogService(new InMemoryAuditLogRepository()));
}
