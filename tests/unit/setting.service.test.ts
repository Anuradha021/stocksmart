import { AuditAction } from '../../src/backend/constants/auditActions';
import { SettingKey } from '../../src/backend/constants/settings';
import { AuditLogService } from '../../src/backend/services/auditLog.service';
import { SettingService } from '../../src/backend/services/setting.service';
import { buildSettingService } from './fakes/buildSettingService';
import { InMemoryAuditLogRepository } from './fakes/InMemoryAuditLogRepository';
import { InMemorySettingRepository } from './fakes/InMemorySettingRepository';

const OWNER_ID = 'owner-id';

describe('SettingService.getNumber', () => {
  it('returns the value saved by the owner', async () => {
    const settingRepository = new InMemorySettingRepository();
    settingRepository.set(SettingKey.MAX_FAILED_LOGIN_ATTEMPTS, '3');

    const maxAttempts = await buildSettingService(settingRepository).getNumber(
      SettingKey.MAX_FAILED_LOGIN_ATTEMPTS,
    );

    expect(maxAttempts).toBe(3);
  });

  it("falls back to the doc's default when the setting was never saved", async () => {
    const settingService = buildSettingService();

    await expect(settingService.getNumber(SettingKey.ACCOUNT_LOCK_MINUTES)).resolves.toBe(15);
  });

  it('refuses a value that is not a number', async () => {
    const settingRepository = new InMemorySettingRepository();
    settingRepository.set(SettingKey.EXPIRY_ALERT_DAYS, 'seven');

    await expect(
      buildSettingService(settingRepository).getNumber(SettingKey.EXPIRY_ALERT_DAYS),
    ).rejects.toThrow('non-numeric');
  });
});

describe('SettingService.getAll', () => {
  it('returns every setting, mixing saved values with defaults', async () => {
    const settingRepository = new InMemorySettingRepository();
    settingRepository.set(SettingKey.EXPIRY_ALERT_DAYS, '5');

    const settings = await buildSettingService(settingRepository).getAll();

    expect(Object.keys(settings).sort()).toEqual(Object.values(SettingKey).sort());
    expect(settings).toMatchObject({ EXPIRY_ALERT_DAYS: 5, DEAD_STOCK_DAYS: 30 });
  });
});

describe('SettingService.updateSettings', () => {
  function buildAuditedSettingService() {
    const auditLogRepository = new InMemoryAuditLogRepository();
    const settingService = new SettingService(
      new InMemorySettingRepository(),
      new AuditLogService(auditLogRepository),
    );
    return { settingService, auditLogRepository };
  }

  it('uses the new value from then on', async () => {
    const { settingService } = buildAuditedSettingService();

    await settingService.updateSettings(OWNER_ID, { EXPIRY_ALERT_DAYS: 5 });

    await expect(settingService.getNumber(SettingKey.EXPIRY_ALERT_DAYS)).resolves.toBe(5);
  });

  it('records only the settings that changed, with old and new values', async () => {
    const { settingService, auditLogRepository } = buildAuditedSettingService();

    await settingService.updateSettings(OWNER_ID, { EXPIRY_ALERT_DAYS: 5, DEAD_STOCK_DAYS: 30 });

    expect(auditLogRepository.entries).toEqual([
      expect.objectContaining({
        userId: OWNER_ID,
        action: AuditAction.SETTINGS_UPDATED,
        oldValue: { EXPIRY_ALERT_DAYS: 7 },
        newValue: { EXPIRY_ALERT_DAYS: 5 },
      }),
    ]);
  });
});
