import { z } from 'zod';
import { SettingKey } from '../constants/settings';
import {
  AT_LEAST_ONE_FIELD_MESSAGE,
  hasAtLeastOneField,
  percentSchema,
  stockLevelSchema,
} from './common.dto';

const MAX_DAYS = 365;
const MAX_MINUTES = 1440;
const MAX_LOGIN_ATTEMPTS = 100;

function wholeNumberUpTo(maximum: number) {
  return z
    .number()
    .int('Must be a whole number')
    .min(1, `Must be between 1 and ${maximum}`)
    .max(maximum, `Must be between 1 and ${maximum}`);
}

const settingSchemas = {
  [SettingKey.DEFAULT_LOW_STOCK_LIMIT]: stockLevelSchema,
  [SettingKey.EXPIRY_ALERT_DAYS]: wholeNumberUpTo(MAX_DAYS),
  [SettingKey.DEAD_STOCK_DAYS]: wholeNumberUpTo(MAX_DAYS),
  [SettingKey.REORDER_SALES_HISTORY_DAYS]: wholeNumberUpTo(MAX_DAYS),
  [SettingKey.REORDER_DAYS_TO_COVER]: wholeNumberUpTo(MAX_DAYS),
  [SettingKey.RETURN_WINDOW_DAYS]: wholeNumberUpTo(MAX_DAYS),
  [SettingKey.DISCOUNT_LIMIT_STAFF_PERCENT]: percentSchema,
  [SettingKey.DISCOUNT_LIMIT_MANAGER_PERCENT]: percentSchema,
  [SettingKey.DISCOUNT_LIMIT_OWNER_PERCENT]: percentSchema,
  [SettingKey.MAX_FAILED_LOGIN_ATTEMPTS]: wholeNumberUpTo(MAX_LOGIN_ATTEMPTS),
  [SettingKey.ACCOUNT_LOCK_MINUTES]: wholeNumberUpTo(MAX_MINUTES),
  [SettingKey.DUPLICATE_PURCHASE_WINDOW_MINUTES]: wholeNumberUpTo(MAX_MINUTES),
} satisfies Record<SettingKey, z.ZodType<number>>;

// Strict: a misspelt setting name is rejected instead of being silently ignored.
export const updateSettingsSchema = z
  .strictObject(settingSchemas)
  .partial()
  .refine(hasAtLeastOneField, { message: AT_LEAST_ONE_FIELD_MESSAGE });

export type UpdateSettingsDto = z.infer<typeof updateSettingsSchema>;
export type SettingsResponseDto = Record<SettingKey, number>;
