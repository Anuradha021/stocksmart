import { Prisma } from '@prisma/client';
import { ConflictError } from '../errors/AppError';

const UNIQUE_CONSTRAINT_VIOLATION = 'P2002';

// The database's unique constraint is the only check that holds when two people save the same
// value at the same moment, so repositories rely on it and translate its error into ours.
export async function rejectDuplicate<T>(write: Promise<T>, conflictMessage: string): Promise<T> {
  try {
    return await write;
  } catch (error) {
    if (isUniqueConstraintViolation(error)) throw new ConflictError(conflictMessage);
    throw error;
  }
}

function isUniqueConstraintViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_CONSTRAINT_VIOLATION;
}
