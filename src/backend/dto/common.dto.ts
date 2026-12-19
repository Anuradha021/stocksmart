import { z } from 'zod';

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 72; // bcrypt silently ignores everything after 72 bytes.

// Upper limits match the database columns, so a too-large number is a clear 400
// instead of a database error.
const MAX_MONEY = 99_999_999.99;
const MAX_STOCK_QUANTITY = 999_999_999.999;
const MAX_PERCENT = 100;
const MAX_LEAD_DAYS = 365;
const SMALLEST_MONEY_STEP = 0.01;
const SMALLEST_QUANTITY_STEP = 0.001;

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters`)
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/\d/, 'Password must contain at least one number');

export const idParamsSchema = z.object({
  id: z.uuid('id must be a valid UUID'),
});

export const positiveMoneySchema = z
  .number()
  .positive('Must be greater than zero')
  .max(MAX_MONEY)
  .multipleOf(SMALLEST_MONEY_STEP, 'Must have at most 2 decimal places');

export const percentSchema = z
  .number()
  .min(0, 'Must be between 0 and 100')
  .max(MAX_PERCENT, 'Must be between 0 and 100')
  .multipleOf(SMALLEST_MONEY_STEP, 'Must have at most 2 decimal places');

export const stockLevelSchema = z
  .number()
  .min(0, 'Must not be negative')
  .max(MAX_STOCK_QUANTITY)
  .multipleOf(SMALLEST_QUANTITY_STEP, 'Must have at most 3 decimal places');

export const leadDaysSchema = z.number().int('Must be a whole number').min(0).max(MAX_LEAD_DAYS);

export const AT_LEAST_ONE_FIELD_MESSAGE = 'Provide at least one field to update';

export function hasAtLeastOneField(changes: object): boolean {
  return Object.keys(changes).length > 0;
}
