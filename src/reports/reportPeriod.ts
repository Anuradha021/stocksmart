import type { ReportPeriodDto } from '../backend/dto/report.dto';
import { addDays, formatCalendarDay } from '../backend/utils/calendarDay';
import { toClosedDayRange } from '../backend/utils/dayRange';

// Without dates a report covers the last 30 days, today included.
const DEFAULT_REPORT_DAYS = 30;

export interface ResolvedPeriod {
  period: ReportPeriodDto;
  startsAt: Date;
  endsBefore: Date;
}

export function resolvePeriod(requested: { from?: string; to?: string }, today: Date): ResolvedPeriod {
  const to = requested.to ?? formatCalendarDay(today);
  const from = requested.from ?? formatCalendarDay(addDays(today, 1 - DEFAULT_REPORT_DAYS));
  return { period: { from, to }, ...toClosedDayRange(from, to) };
}
