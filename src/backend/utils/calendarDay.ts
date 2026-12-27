// The database stores an expiry date as midnight UTC of that day. A "calendar day" here has the
// same form, so the two can be compared directly.

const ISO_DATE_LENGTH = 'YYYY-MM-DD'.length;
const MILLISECONDS_PER_DAY = 86_400_000;

// "Today" is the day on the shop's own clock (server local time), not the UTC day.
export function toCalendarDay(moment: Date): Date {
  return new Date(Date.UTC(moment.getFullYear(), moment.getMonth(), moment.getDate()));
}

export function parseCalendarDay(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`);
}

export function formatCalendarDay(day: Date): string {
  return day.toISOString().slice(0, ISO_DATE_LENGTH);
}

export function addDays(day: Date, numberOfDays: number): Date {
  const laterDay = new Date(day);
  laterDay.setUTCDate(laterDay.getUTCDate() + numberOfDays);
  return laterDay;
}

export function countDaysBetween(earlierDay: Date, laterDay: Date): number {
  return Math.round((laterDay.getTime() - earlierDay.getTime()) / MILLISECONDS_PER_DAY);
}

// The moment the shop's day starts, for comparing a calendar day with timestamps such as a sale date.
export function startOfShopDay(day: Date): Date {
  return new Date(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate());
}
