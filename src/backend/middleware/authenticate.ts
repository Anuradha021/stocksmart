import type { RequestHandler, Response } from 'express';
import { UnauthorizedError } from '../errors/AppError';
import type { AuthenticatedUser, AuthService } from '../services/auth.service';

const BEARER_PREFIX = 'Bearer ';
const CURRENT_USER_KEY = 'currentUser';

export function createAuthenticate(authService: AuthService): RequestHandler {
  return async (req, res, next) => {
    const token = extractBearerToken(req.headers.authorization);
    res.locals[CURRENT_USER_KEY] = await authService.authenticateToken(token);
    next();
  };
}

// Typed access to the user that authenticate() stored, so controllers never
// read res.locals directly.
export function getCurrentUser(res: Response): AuthenticatedUser {
  const currentUser = res.locals[CURRENT_USER_KEY] as AuthenticatedUser | undefined;
  if (!currentUser) throw new UnauthorizedError();
  return currentUser;
}

function extractBearerToken(authorizationHeader: string | undefined): string {
  if (!authorizationHeader?.startsWith(BEARER_PREFIX)) {
    throw new UnauthorizedError('Missing or malformed Authorization header (expected "Bearer <token>")');
  }
  return authorizationHeader.slice(BEARER_PREFIX.length);
}
