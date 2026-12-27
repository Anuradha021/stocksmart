import request from 'supertest';
import { Router } from 'express';
import { z } from 'zod';
import { createApp } from '../../src/app';
import { disconnectDatabase } from '../../src/backend/config/database';
import { BusinessRuleError } from '../../src/backend/errors/AppError';
import { errorHandler } from '../../src/backend/middleware/errorHandler';
import { validate } from '../../src/backend/middleware/validate';

afterAll(async () => {
  await disconnectDatabase();
});

describe('GET /health', () => {
  it('reports the API and database as up', async () => {
    const res = await request(createApp()).get('/health');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', database: 'up' });
  });

  it('is also available under /api/health', async () => {
    const res = await request(createApp()).get('/api/health');
    expect(res.status).toBe(200);
  });
});

describe('Central error handling', () => {
  it('returns a consistent 404 for unknown routes', async () => {
    const res = await request(createApp()).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Route GET /api/does-not-exist not found' },
    });
  });

  it('returns 400 INVALID_JSON for a malformed body', async () => {
    const res = await request(createApp())
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });
});

describe('validate middleware + AppError', () => {
  // A small throwaway app that uses the real middleware.
  const buildTestApp = () => {
    const express = require('express');
    const app = express();
    app.use(express.json());

    const router = Router();
    router.post(
      '/items',
      validate({ body: z.object({ quantity: z.number().int().positive() }) }),
      (req, res) => {
        res.status(201).json({ quantity: req.body.quantity });
      },
    );
    router.get('/rule', () => {
      throw new BusinessRuleError('INSUFFICIENT_STOCK', 'Only 2 units available');
    });
    app.use(router);
    app.use(errorHandler);
    return app;
  };

  it('passes valid input through', async () => {
    const res = await request(buildTestApp()).post('/items').send({ quantity: 3 });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ quantity: 3 });
  });

  it('rejects invalid input with VALIDATION_ERROR and field details', async () => {
    const res = await request(buildTestApp()).post('/items').send({ quantity: -1 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0]).toMatchObject({ location: 'body', path: 'quantity' });
  });

  it('maps a thrown AppError to its status code and code', async () => {
    const res = await request(buildTestApp()).get('/rule');

    expect(res.status).toBe(422);
    expect(res.body.error).toEqual({ code: 'INSUFFICIENT_STOCK', message: 'Only 2 units available' });
  });
});
