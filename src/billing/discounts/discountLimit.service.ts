import { Role } from '@prisma/client';
import { SettingKey } from '../../backend/constants/settings';
import { ForbiddenError } from '../../backend/errors/AppError';
import type { SettingService } from '../../backend/services/setting.service';

const LIMIT_SETTING_BY_ROLE: Partial<Record<Role, SettingKey>> = {
  [Role.STAFF]: SettingKey.DISCOUNT_LIMIT_STAFF_PERCENT,
  [Role.MANAGER]: SettingKey.DISCOUNT_LIMIT_MANAGER_PERCENT,
  [Role.OWNER]: SettingKey.DISCOUNT_LIMIT_OWNER_PERCENT,
};

// Knows the largest discount each role may give on one bill.
export class DiscountLimitService {
  constructor(private readonly settingService: SettingService) {}

  getLimitPercent(role: Role): Promise<number> {
    const limitSetting = LIMIT_SETTING_BY_ROLE[role];
    if (!limitSetting) throw new ForbiddenError(`The role ${role} may not create sales`);
    return this.settingService.getNumber(limitSetting);
  }
}
