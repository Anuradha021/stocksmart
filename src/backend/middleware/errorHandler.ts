import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError, NotFoundError } from '../errors/AppError';
import { env } from '../config/env';

// One shape for every error, so the console client (and any future UI) can handle
// all failures with the same code.
export interface ErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
};

// Must be registered after all routes: Express only reaches an error handler
// that comes later in the chain than the code that failed.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    const body: ErrorResponse = {
      error: { code: err.code, message: err.message, details: err.details },
    };
    res.status(err.statusCode).json(body);
    return;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' } });
    return;
  }

  // Anything else is a bug: log it, but never leak internals to the client.
  console.error('[unhandled error]', err);
  const body: ErrorResponse = {
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Something went wrong',
      ...(env.NODE_ENV === 'development' && { details: String(err?.stack ?? err) }),
    },
  };
  res.status(500).json(body);
};
