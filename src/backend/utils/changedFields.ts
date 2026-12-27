import type { Prisma } from '@prisma/client';

export interface FieldChanges {
  oldValue: Prisma.InputJsonObject;
  newValue: Prisma.InputJsonObject;
}

// Compares flat records of primitive values, which is what the response DTOs are.
export function pickChangedFields(
  before: Prisma.InputJsonObject,
  after: Prisma.InputJsonObject,
): FieldChanges {
  const changedFields = Object.keys(after).filter((field) => before[field] !== after[field]);
  return { oldValue: pickFields(before, changedFields), newValue: pickFields(after, changedFields) };
}

function pickFields(record: Prisma.InputJsonObject, fields: string[]): Prisma.InputJsonObject {
  return Object.fromEntries(fields.map((field) => [field, record[field]]));
}
