// The database stores an expiry date as midnight UTC of that day. A "calendar day" here has the
// same form, so the two can be compared directly.

const ISO_DATE_LENGTH = 'YYYY-MM-DD'.length;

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
