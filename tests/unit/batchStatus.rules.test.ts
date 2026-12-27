import { BatchStatus } from '@prisma/client';
import { parseCalendarDay, toCalendarDay } from '../../src/backend/utils/calendarDay';
import { determineBatchStatus } from '../../src/rules/batchStatus.rules';
import { buildBatch } from '../helpers/batches';

const EXPIRY_WINDOW = { today: parseCalendarDay('2026-12-19'), alertDays: 7 };

describe('determineBatchStatus', () => {
  it.each([
    ['2026-12-18', BatchStatus.EXPIRED],
    ['2026-12-19', BatchStatus.NEAR_EXPIRY],
    ['2026-12-26', BatchStatus.NEAR_EXPIRY],
    ['2026-12-27', BatchStatus.ACTIVE],
  ])('gives a batch that expires on %s the status %s', (expiresOn, expectedStatus) => {
    expect(determineBatchStatus(buildBatch({ expiresOn }), EXPIRY_WINDOW)).toBe(expectedStatus);
  });

  it('calls an empty batch DEPLETED, even after its expiry date', () => {
    const batch = buildBatch({ quantity: 0, expiresOn: '2026-12-01' });

    expect(determineBatchStatus(batch, EXPIRY_WINDOW)).toBe(BatchStatus.DEPLETED);
  });

  it('S9: never expires a batch of a product that does not track expiry', () => {
    const bucketBatch = buildBatch({ expiresOn: '2026-12-01', product: { tracksExpiry: false } });

    expect(determineBatchStatus(bucketBatch, EXPIRY_WINDOW)).toBe(BatchStatus.ACTIVE);
  });
});

describe('toCalendarDay', () => {
  it("uses the shop's local day, even just after midnight", () => {
    const justAfterMidnight = new Date(2026, 11, 19, 0, 5);

    expect(toCalendarDay(justAfterMidnight)).toEqual(parseCalendarDay('2026-12-19'));
  });
});
