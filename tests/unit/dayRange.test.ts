import { toDayRange } from '../../src/backend/utils/dayRange';

describe('toDayRange', () => {
  it('covers the whole last day', () => {
    const range = toDayRange({ from: '2026-12-17', to: '2026-12-18' });

    expect(range).toEqual({ startsAt: new Date(2026, 11, 17), endsBefore: new Date(2026, 11, 19) });
  });

  it('moves into the next month after the last day of a month', () => {
    const range = toDayRange({ to: '2026-12-31' });

    expect(range.endsBefore).toEqual(new Date(2027, 0, 1));
  });

  it('leaves a side open when its day is not given', () => {
    expect(toDayRange({})).toEqual({ startsAt: undefined, endsBefore: undefined });
  });
});
