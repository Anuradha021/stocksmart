import request from 'supertest';
import { Role } from '@prisma/client';
import { createApp } from '../../src/app';
import { disconnectDatabase } from '../../src/backend/config/database';
import { createClientFor } from '../helpers/api';
import { createDairyCategory } from '../helpers/catalogue';
import { resetDatabase } from '../helpers/database';

const app = createApp();
const PET_CARE = { name: 'pet care', defaultTaxRate: 18, tracksExpiryDefault: false };
const UNKNOWN_ID = '3f0e8a52-5a0c-4c53-9c1f-0d6d3b1c2a10';

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

describe('POST /api/categories', () => {
  it.each([Role.OWNER, Role.MANAGER])('lets a %s add a category, stored as PET_CARE', async (role) => {
    const { client } = await createClientFor(app, role);

    const response = await client.post('/api/categories').send(PET_CARE);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ ...PET_CARE, name: 'PET_CARE' });
  });

  it.each([Role.STAFF, Role.AUDITOR])('refuses a %s with 403', async (role) => {
    const { client } = await createClientFor(app, role);

    const response = await client.post('/api/categories').send(PET_CARE);

    expect(response.status).toBe(403);
  });

  it('rejects the same name written differently with 409', async () => {
    const { client } = await createClientFor(app, Role.MANAGER);
    await client.post('/api/categories').send(PET_CARE);

    const response = await client.post('/api/categories').send({ ...PET_CARE, name: 'PET_CARE' });

    expect(response.status).toBe(409);
  });
});

describe('GET /api/categories', () => {
  it.each(Object.values(Role))('shows the list to a %s', async (role) => {
    await createDairyCategory();
    const { client } = await createClientFor(app, role);

    const response = await client.get('/api/categories');

    expect(response.status).toBe(200);
    expect(response.body).toEqual([expect.objectContaining({ name: 'DAIRY', defaultTaxRate: 5 })]);
  });

  it('requires a token', async () => {
    const response = await request(app).get('/api/categories');

    expect(response.status).toBe(401);
  });
});

describe('PUT /api/categories/:id', () => {
  it('changes only the given fields', async () => {
    const category = await createDairyCategory();
    const { client } = await createClientFor(app, Role.MANAGER);

    const response = await client.put(`/api/categories/${category.id}`).send({ defaultTaxRate: 12 });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ name: 'DAIRY', defaultTaxRate: 12, tracksExpiryDefault: true });
  });

  it('rejects an empty update with 400', async () => {
    const category = await createDairyCategory();
    const { client } = await createClientFor(app, Role.MANAGER);

    const response = await client.put(`/api/categories/${category.id}`).send({});

    expect(response.status).toBe(400);
  });

  it('answers 404 for an unknown category', async () => {
    const { client } = await createClientFor(app, Role.MANAGER);

    const response = await client.put(`/api/categories/${UNKNOWN_ID}`).send({ defaultTaxRate: 12 });

    expect(response.status).toBe(404);
  });
});
