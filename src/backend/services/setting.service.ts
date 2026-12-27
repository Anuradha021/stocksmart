import { DEFAULT_SETTINGS, type SettingKey } from '../constants/settings';
import type { ISettingRepository } from '../repositories/setting.repository';

export class SettingService {
  constructor(private readonly settingRepository: ISettingRepository) {}

  // Falls back to the doc's default when the row is missing, so a fresh database still
  // behaves correctly before the owner has saved any settings.
  async getNumber(key: SettingKey): Promise<number> {
    const storedValue = (await this.settingRepository.findValue(key)) ?? DEFAULT_SETTINGS[key];
    const numericValue = Number(storedValue);
    if (!Number.isFinite(numericValue)) {
      throw new Error(`Setting ${key} has a non-numeric value "${storedValue}"`);
    }
    return numericValue;
  }
}
