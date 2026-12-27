import type { PrismaClient } from '@prisma/client';
import type { SettingKey } from '../constants/settings';

export interface ISettingRepository {
  findValue(key: SettingKey): Promise<string | null>;
}

export class PrismaSettingRepository implements ISettingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findValue(key: SettingKey): Promise<string | null> {
    const setting = await this.prisma.setting.findUnique({ where: { key } });
    return setting?.value ?? null;
  }
}
