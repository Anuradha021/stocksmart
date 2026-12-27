import type { SettingKey } from '../../../src/backend/constants/settings';
import type { ISettingRepository } from '../../../src/backend/repositories/setting.repository';

export class InMemorySettingRepository implements ISettingRepository {
  private readonly valuesByKey = new Map<SettingKey, string>();

  set(key: SettingKey, value: string): void {
    this.valuesByKey.set(key, value);
  }

  async findValue(key: SettingKey): Promise<string | null> {
    return this.valuesByKey.get(key) ?? null;
  }
}
