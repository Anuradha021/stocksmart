import { addMinutes, type IClock } from '../../../src/backend/utils/clock';

export class FakeClock implements IClock {
  constructor(private currentTime = new Date('2026-12-14T10:00:00Z')) {}

  now(): Date {
    return this.currentTime;
  }

  advanceMinutes(minutes: number): void {
    this.currentTime = addMinutes(this.currentTime, minutes);
  }
}
