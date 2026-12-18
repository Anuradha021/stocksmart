import type { RequestHandler } from 'express';
import { PasswordChangeRequiredError } from '../errors/AppError';
import { getCurrentUser } from './authenticate';

// Enforced as middleware rather than inside each service, so a new endpoint
// cannot forget the check: it only has to be mounted behind this gate.
export const requirePasswordChanged: RequestHandler = (_req, res, next) => {
  if (getCurrentUser(res).mustChangePassword) {
    throw new PasswordChangeRequiredError();
  }
  next();
};
