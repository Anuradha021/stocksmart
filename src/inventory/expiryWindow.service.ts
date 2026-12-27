import { SettingKey } from '../backend/constants/settings';
import type { SettingService } from '../backend/services/setting.service';
import { toCalendarDay } from '../backend/utils/calendarDay';
import type { IClock } from '../backend/utils/clock';
import type { ExpiryWindow } from '../rules/expiry.rules';

// Answers "which day is it, and how many days ahead do we warn about expiry?".
export class ExpiryWindowService {
  constructor(
    private readonly settingService: SettingService,
    private readonly clock: IClock,
  ) {}

  async getCurrentWindow(): Promise<ExpiryWindow> {
    return {
      today: toCalendarDay(this.clock.now()),
      alertDays: await this.settingService.getNumber(SettingKey.EXPIRY_ALERT_DAYS),
    };
  }
}
