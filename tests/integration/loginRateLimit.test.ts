import express, { type Express } from 'express';
import request from 'supertest';
import { errorHandler } from '../../src/backend/middleware/errorHandler';
import { createLoginRateLimiter } from '../../src/backend/middleware/loginRateLimit';

function buildAppWithLimiter(maxAttempts: number, enabled: boolean): Express {
  const app = express();
  app.use(
    '/login',
    createLoginRateLimiter({ windowMs: 60_000, maxAttempts, enabled }),
    (_request, response) => response.status(200).json({ ok: true }),
  );
  app.use(errorHandler);
  return app;
}

describe('login rate limiter', () => {
  it('serves requests up to the limit, then answers 429 in the standard error shape', async () => {
    const app = buildAppWithLimiter(2, true);

    const first = await request(app).post('/login');
    const second = await request(app).post('/login');
    const third = await request(app).post('/login');

    expect([first.status, second.status]).toEqual([200, 200]);
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
  });

  it('does not throttle at all when disabled, so the test suite is never rate limited', async () => {
    const app = buildAppWithLimiter(1, false);

    const first = await request(app).post('/login');
    const second = await request(app).post('/login');

    expect([first.status, second.status]).toEqual([200, 200]);
  });
});
