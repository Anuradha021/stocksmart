import express, { type Express } from 'express';
import { env } from './backend/config/env';
import { createContainer, type AppContainer } from './backend/container';
import { createApiRouter } from './backend/routes';
import { getHealth } from './backend/controllers/health.controller';
import { errorHandler, notFoundHandler } from './backend/middleware/errorHandler';
import { createLoginRateLimiter } from './backend/middleware/loginRateLimit';

const MILLISECONDS_PER_MINUTE = 60_000;

/**
 * Builds the Express app without starting a server,
 * so tests (Supertest) can import it directly.
 */
export function createApp(container: AppContainer = createContainer()): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', getHealth);
  app.use(
    '/api/auth/login',
    createLoginRateLimiter({
      windowMs: env.LOGIN_RATE_LIMIT_WINDOW_MINUTES * MILLISECONDS_PER_MINUTE,
      maxAttempts: env.LOGIN_RATE_LIMIT_MAX_ATTEMPTS,
      enabled: env.NODE_ENV !== 'test',
    }),
  );
  app.use('/api', createApiRouter(container));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
