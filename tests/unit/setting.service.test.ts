import { SettingKey } from '../../src/backend/constants/settings';
import { SettingService } from '../../src/backend/services/setting.service';
import { InMemorySettingRepository } from './fakes/InMemorySettingRepository';

describe('SettingService.getNumber', () => {
  it('returns the value saved by the owner', async () => {
    const settingRepository = new InMemorySettingRepository();
    settingRepository.set(SettingKey.MAX_FAILED_LOGIN_ATTEMPTS, '3');

    const maxAttempts = await new SettingService(settingRepository).getNumber(
      SettingKey.MAX_FAILED_LOGIN_ATTEMPTS,
    );

    expect(maxAttempts).toBe(3);
  });

  it("falls back to the doc's default when the setting was never saved", async () => {
    const settingService = new SettingService(new InMemorySettingRepository());

    await expect(settingService.getNumber(SettingKey.ACCOUNT_LOCK_MINUTES)).resolves.toBe(15);
  });

  it('refuses a value that is not a number', async () => {
    const settingRepository = new InMemorySettingRepository();
    settingRepository.set(SettingKey.EXPIRY_ALERT_DAYS, 'seven');

    await expect(
      new SettingService(settingRepository).getNumber(SettingKey.EXPIRY_ALERT_DAYS),
    ).rejects.toThrow('non-numeric');
  });
});
