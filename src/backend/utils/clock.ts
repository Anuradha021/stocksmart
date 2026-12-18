// Services ask this for "now" instead of calling new Date() directly, so tests can freeze
// or move time (for example, to check that a 15-minute account lock has expired).
export interface IClock {
  now(): Date;
}

export class SystemClock implements IClock {
  now(): Date {
    return new Date();
  }
}

const MILLISECONDS_PER_MINUTE = 60_000;

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * MILLISECONDS_PER_MINUTE);
}
