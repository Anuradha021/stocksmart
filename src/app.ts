import express, { type Express } from 'express';
import { apiRouter } from './backend/routes';
import { getHealth } from './backend/controllers/health.controller';
import { errorHandler, notFoundHandler } from './backend/middleware/errorHandler';

/**
 * Builds the Express app without starting a server,
 * so tests (Supertest) can import it directly.
 */
export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', getHealth);
  app.use('/api', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
