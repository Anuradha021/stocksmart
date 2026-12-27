import type { RequestHandler } from 'express';
import type { Role } from '@prisma/client';
import { ForbiddenError } from '../errors/AppError';
import { getCurrentUser } from './authenticate';

export function authorize(...allowedRoles: Role[]): RequestHandler {
  return (_req, res, next) => {
    if (!allowedRoles.includes(getCurrentUser(res).role)) {
      throw new ForbiddenError();
    }
    next();
  };
}
