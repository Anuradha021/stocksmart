import { Prisma } from '@prisma/client';

// Money and quantities are calculated with Decimal, because ordinary JavaScript numbers
// cannot store values like 0.1 exactly.
export const Decimal = Prisma.Decimal;
export type Decimal = Prisma.Decimal;

export function sumDecimals(values: Decimal[]): Decimal {
  return values.reduce((sum, value) => sum.plus(value), new Decimal(0));
}
