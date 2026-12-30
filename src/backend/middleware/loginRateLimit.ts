import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { TooManyRequestsError } from '../errors/AppError';

export interface LoginRateLimitOptions {
  windowMs: number;
  maxAttempts: number;
  // Off under test, where many cases log in from the same address.
  enabled: boolean;
}

// Caps login attempts per IP address. This is the only defence against a caller who brute-forces
// a password or keeps an account locked by sending just enough wrong passwords each lock window.
export function createLoginRateLimiter({
  windowMs,
  maxAttempts,
  enabled,
}: LoginRateLimitOptions): RequestHandler {
  if (!enabled) return (_request, _response, next) => next();
  return rateLimit({
    windowMs,
    limit: maxAttempts,
    standardHeaders: true,
    legacyHeaders: false,
    // Let the central error handler build the response, so a 429 looks like every other error.
    handler: (_request, _response, next) => next(new TooManyRequestsError()),
  });
}
