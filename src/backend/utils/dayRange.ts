export interface DayRange {
  startsAt?: Date;
  endsBefore?: Date;
}

// Days are counted in the server's local time, because "18 December" means the shop's
// calendar day, not the UTC day. The end is exclusive so the whole last day is included.
export function toDayRange(days: { from?: string; to?: string }): DayRange {
  return {
    startsAt: days.from ? startOfDay(days.from) : undefined,
    endsBefore: days.to ? startOfNextDay(days.to) : undefined,
  };
}

export function toClosedDayRange(from: string, to: string): Required<DayRange> {
  return { startsAt: startOfDay(from), endsBefore: startOfNextDay(to) };
}

function startOfDay(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00`);
}

function startOfNextDay(isoDate: string): Date {
  const nextDay = startOfDay(isoDate);
  nextDay.setDate(nextDay.getDate() + 1);
  return nextDay;
}
