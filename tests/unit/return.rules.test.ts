import { Role, SaleStatus } from '@prisma/client';
import { ErrorCode } from '../../src/backend/constants/errorCodes';
import { ForbiddenError } from '../../src/backend/errors/AppError';
import { parseCalendarDay } from '../../src/backend/utils/calendarDay';
import {
  ensureRoleMayReturn,
  ensureSaleCanBeCancelled,
  ensureSaleCanBeReturned,
  isAfterReturnWindow,
} from '../../src/rules/return.rules';

const TODAY = parseCalendarDay('2026-12-20');
const TODAYS_BILL = { billNumber: 'SS-1', status: SaleStatus.COMPLETED, saleDate: new Date(2026, 11, 20, 9) };
const OLD_BILL = { ...TODAYS_BILL, saleDate: new Date(2026, 11, 10, 9) };

describe('ensureRoleMayReturn', () => {
  it("lets Staff take a return on today's bill", () => {
    expect(() => ensureRoleMayReturn(Role.STAFF, TODAYS_BILL, TODAY)).not.toThrow();
  });

  it('S36: refuses Staff a return on an older bill', () => {
    expect(() => ensureRoleMayReturn(Role.STAFF, OLD_BILL, TODAY)).toThrow(ForbiddenError);
  });

  it.each([Role.MANAGER, Role.OWNER])('S36: lets a %s approve a return on an older bill', (role) => {
    expect(() => ensureRoleMayReturn(role, OLD_BILL, TODAY)).not.toThrow();
  });
});

describe('isAfterReturnWindow', () => {
  it.each([
    [new Date(2026, 11, 13, 23), false],
    [new Date(2026, 11, 12, 23), true],
  ])('with a 7-day window, a bill from %s is after the window: %s', (saleDate, expected) => {
    expect(isAfterReturnWindow({ ...TODAYS_BILL, saleDate }, TODAY, 7)).toBe(expected);
  });
});

describe('bill status checks', () => {
  it.each([SaleStatus.CANCELLED, SaleStatus.RETURNED])('refuses a return on a %s bill', (status) => {
    expect(() => ensureSaleCanBeReturned({ ...TODAYS_BILL, status })).toThrow(
      expect.objectContaining({ code: ErrorCode.SALE_NOT_RETURNABLE }),
    );
  });

  it.each([SaleStatus.PARTIALLY_RETURNED, SaleStatus.CANCELLED])('refuses to cancel a %s bill', (status) => {
    expect(() => ensureSaleCanBeCancelled({ ...TODAYS_BILL, status })).toThrow(
      expect.objectContaining({ code: ErrorCode.SALE_NOT_CANCELLABLE }),
    );
  });
});
