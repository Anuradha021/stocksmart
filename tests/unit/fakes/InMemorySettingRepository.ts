import type { SettingKey } from '../../../src/backend/constants/settings';
import type {
  ISettingRepository,
  StoredSettings,
} from '../../../src/backend/repositories/setting.repository';

export class InMemorySettingRepository implements ISettingRepository {
  private settings: StoredSettings = {};

  set(key: SettingKey, value: string): void {
    this.settings[key] = value;
  }

  async findValue(key: SettingKey): Promise<string | null> {
    return this.settings[key] ?? null;
  }

  async findAll(): Promise<StoredSettings> {
    return { ...this.settings };
  }

  async saveAll(settings: StoredSettings): Promise<void> {
    this.settings = { ...this.settings, ...settings };
  }
}
