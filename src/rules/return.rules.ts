import { ReturnOutcome, ReturnReason, Role, SaleStatus } from '@prisma/client';
import { ErrorCode } from '../backend/constants/errorCodes';
import { BusinessRuleError, ForbiddenError } from '../backend/errors/AppError';
import { addDays, toCalendarDay } from '../backend/utils/calendarDay';
import { isExpired, type PerishableBatch } from './expiry.rules';

const RETURNABLE_STATUSES: SaleStatus[] = [SaleStatus.COMPLETED, SaleStatus.PARTIALLY_RETURNED];
const UNSELLABLE_REASONS: ReturnReason[] = [ReturnReason.DAMAGED, ReturnReason.EXPIRED];

export interface ReturnableSale {
  billNumber: string;
  status: SaleStatus;
  saleDate: Date;
}

export function ensureSaleCanBeReturned(sale: ReturnableSale): void {
  if (RETURNABLE_STATUSES.includes(sale.status)) return;
  throw new BusinessRuleError(
    ErrorCode.SALE_NOT_RETURNABLE,
    `Bill ${sale.billNumber} is ${sale.status}, so nothing more can be returned`,
  );
}

// The doc lets Staff handle returns of the same day only; anything older needs a Manager or Owner.
export function ensureRoleMayReturn(role: Role, sale: ReturnableSale, today: Date): void {
  if (role !== Role.STAFF || toCalendarDay(sale.saleDate).getTime() === today.getTime()) return;
  throw new ForbiddenError(
    `Staff can only take returns on bills from today. Ask a Manager or Owner to return items from bill ${sale.billNumber}.`,
  );
}

export function isAfterReturnWindow(sale: ReturnableSale, today: Date, returnWindowDays: number): boolean {
  return today > addDays(toCalendarDay(sale.saleDate), returnWindowDays);
}

// A returned item goes back on the shelf only if it can still be sold.
export function decideReturnOutcome(
  reason: ReturnReason,
  batch: PerishableBatch,
  today: Date,
): ReturnOutcome {
  const isSellable = !UNSELLABLE_REASONS.includes(reason) && !isExpired(batch, today);
  return isSellable ? ReturnOutcome.RESTOCKED : ReturnOutcome.WRITTEN_OFF;
}

export function ensureSaleCanBeCancelled(sale: ReturnableSale): void {
  if (sale.status === SaleStatus.COMPLETED) return;
  throw new BusinessRuleError(
    ErrorCode.SALE_NOT_CANCELLABLE,
    `Bill ${sale.billNumber} is ${sale.status}. Only a bill without returns can be cancelled; ` +
      'use a sales return instead.',
  );
}
