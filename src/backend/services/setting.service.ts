import { AuditAction, AuditEntity } from '../constants/auditActions';
import { DEFAULT_SETTINGS, SettingKey } from '../constants/settings';
import type { SettingsResponseDto, UpdateSettingsDto } from '../dto/setting.dto';
import type { ISettingRepository, StoredSettings } from '../repositories/setting.repository';
import type { AuditLogService } from './auditLog.service';

export class SettingService {
  constructor(
    private readonly settingRepository: ISettingRepository,
    private readonly auditLogService: AuditLogService,
  ) {}

  // Falls back to the doc's default when the row is missing, so a fresh database still
  // behaves correctly before the owner has saved any settings.
  async getNumber(key: SettingKey): Promise<number> {
    const storedValue = (await this.settingRepository.findValue(key)) ?? DEFAULT_SETTINGS[key];
    return parseSettingValue(key, storedValue);
  }

  async getAll(): Promise<SettingsResponseDto> {
    const storedSettings = await this.settingRepository.findAll();
    const numericSettings = Object.values(SettingKey).map((key) => [
      key,
      parseSettingValue(key, storedSettings[key] ?? DEFAULT_SETTINGS[key]),
    ]);
    return Object.fromEntries(numericSettings);
  }

  async updateSettings(ownerId: string, changes: UpdateSettingsDto): Promise<SettingsResponseDto> {
    const before = await this.getAll();
    await this.settingRepository.saveAll(toStoredSettings(changes));
    const after = await this.getAll();
    await this.auditLogService.recordUpdate({
      userId: ownerId,
      action: AuditAction.SETTINGS_UPDATED,
      entity: AuditEntity.SETTING,
      before,
      after,
    });
    return after;
  }
}

function parseSettingValue(key: SettingKey, storedValue: string): number {
  const numericValue = Number(storedValue);
  if (!Number.isFinite(numericValue)) {
    throw new Error(`Setting ${key} has a non-numeric value "${storedValue}"`);
  }
  return numericValue;
}

function toStoredSettings(changes: UpdateSettingsDto): StoredSettings {
  return Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, String(value)]));
}
