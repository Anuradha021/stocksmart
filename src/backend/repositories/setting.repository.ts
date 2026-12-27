import type { PrismaClient } from '@prisma/client';
import { SettingKey } from '../constants/settings';

export type StoredSettings = Partial<Record<SettingKey, string>>;

export interface ISettingRepository {
  /** Returns null when the owner never saved this setting; the service then uses the default. */
  findValue(key: SettingKey): Promise<string | null>;
  findAll(): Promise<StoredSettings>;
  /** Saves all values or none of them. */
  saveAll(settings: StoredSettings): Promise<void>;
}

export class PrismaSettingRepository implements ISettingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findValue(key: SettingKey): Promise<string | null> {
    const setting = await this.prisma.setting.findUnique({ where: { key } });
    return setting?.value ?? null;
  }

  async findAll(): Promise<StoredSettings> {
    const settings = await this.prisma.setting.findMany({
      where: { key: { in: Object.values(SettingKey) } },
    });
    return Object.fromEntries(settings.map(({ key, value }) => [key, value]));
  }

  async saveAll(settings: StoredSettings): Promise<void> {
    const saves = Object.entries(settings).map(([key, value]) =>
      this.prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } }),
    );
    await this.prisma.$transaction(saves);
  }
}
