import { Role } from '@prisma/client';
import { SettingKey } from '../../src/backend/constants/settings';
import { DiscountLimitService } from '../../src/billing/discounts/discountLimit.service';
import { buildSettingService } from './fakes/buildSettingService';
import { InMemorySettingRepository } from './fakes/InMemorySettingRepository';

describe('DiscountLimitService', () => {
  it.each([
    [Role.STAFF, 5],
    [Role.MANAGER, 15],
    [Role.OWNER, 50],
  ])('gives a %s the default limit of %d%%', async (role, expectedLimit) => {
    const discountLimitService = new DiscountLimitService(buildSettingService());

    await expect(discountLimitService.getLimitPercent(role)).resolves.toBe(expectedLimit);
  });

  it('follows the limit that the owner saved in the settings', async () => {
    const settingRepository = new InMemorySettingRepository();
    settingRepository.set(SettingKey.DISCOUNT_LIMIT_STAFF_PERCENT, '8');
    const discountLimitService = new DiscountLimitService(buildSettingService(settingRepository));

    await expect(discountLimitService.getLimitPercent(Role.STAFF)).resolves.toBe(8);
  });
});
