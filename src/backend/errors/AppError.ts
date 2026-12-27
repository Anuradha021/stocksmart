import { ErrorCode } from '../constants/errorCodes';

/**
 * Base class for all expected (business / client) errors.
 * Services throw these; the central error handler turns them into HTTP responses.
 */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(details: unknown, message = 'Request validation failed') {
    super(400, 'VALIDATION_ERROR', message, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(401, 'UNAUTHORIZED', message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action') {
    super(403, 'FORBIDDEN', message);
  }
}

export class PasswordChangeRequiredError extends AppError {
  constructor() {
    super(403, ErrorCode.PASSWORD_CHANGE_REQUIRED, 'You must change your password before continuing');
  }
}

// 423 Locked: the credentials may be right, but the account is temporarily blocked.
export class AccountLockedError extends AppError {
  constructor(lockedUntil: Date) {
    super(423, ErrorCode.ACCOUNT_LOCKED, 'Too many failed login attempts. Try again later.', {
      lockedUntil: lockedUntil.toISOString(),
    });
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(404, 'NOT_FOUND', message);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, details?: unknown) {
    super(409, 'CONFLICT', message, details);
  }
}

// 409 with its own code, so a client can tell "please confirm" apart from a plain conflict.
export class PossibleDuplicatePurchaseError extends AppError {
  constructor(details: { purchaseId: string; purchaseDate: string }) {
    super(
      409,
      ErrorCode.POSSIBLE_DUPLICATE_PURCHASE,
      'A purchase with the same supplier, product, quantity and batch number was just recorded. ' +
        'Send confirmDuplicate: true if this is really a second purchase.',
      details,
    );
  }
}

/** A business rule was broken, e.g. selling more than the available stock. */
export class BusinessRuleError extends AppError {
  constructor(code: string, message: string, details?: unknown) {
    super(422, code, message, details);
  }
}
