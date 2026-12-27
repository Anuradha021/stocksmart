import { addDays } from '../backend/utils/calendarDay';

export interface PerishableBatch {
  expiryDate: Date | null;
  product: { tracksExpiry: boolean };
}

export interface ExpiryWindow {
  today: Date;
  alertDays: number;
}

// A batch can still be sold on its expiry date, so it is expired only from the next day on.
export function isExpired(batch: PerishableBatch, today: Date): boolean {
  const expiryDate = getTrackedExpiryDate(batch);
  return expiryDate !== null && expiryDate < today;
}

export function isNearExpiry(batch: PerishableBatch, { today, alertDays }: ExpiryWindow): boolean {
  const expiryDate = getTrackedExpiryDate(batch);
  return expiryDate !== null && expiryDate >= today && expiryDate <= addDays(today, alertDays);
}

// A bucket may be bought with an expiry date written on it, but that date has no effect.
function getTrackedExpiryDate(batch: PerishableBatch): Date | null {
  return batch.product.tracksExpiry ? batch.expiryDate : null;
}
