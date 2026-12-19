import { Role } from '@prisma/client';
import { createApp } from '../../src/app';
import { disconnectDatabase } from '../../src/backend/config/database';
import { createClientFor } from '../helpers/api';
import { resetDatabase } from '../helpers/database';

const app = createApp();

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

describe('GET /api/settings', () => {
  it('shows the owner the default settings on a fresh database', async () => {
    const { client } = await createClientFor(app, Role.OWNER);

    const response = await client.get('/api/settings');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ EXPIRY_ALERT_DAYS: 7, DEAD_STOCK_DAYS: 30 });
  });

  it('S5: refuses Staff with 403', async () => {
    const { client } = await createClientFor(app, Role.STAFF);

    const response = await client.get('/api/settings');

    expect(response.status).toBe(403);
  });

  it.each([Role.MANAGER, Role.AUDITOR])('refuses a %s with 403', async (role) => {
    const { client } = await createClientFor(app, role);

    const response = await client.get('/api/settings');

    expect(response.status).toBe(403);
  });
});

describe('PUT /api/settings', () => {
  it('saves the new value and leaves the other settings alone', async () => {
    const { client } = await createClientFor(app, Role.OWNER);

    await client.put('/api/settings').send({ EXPIRY_ALERT_DAYS: 5 });

    const { body: settings } = await client.get('/api/settings');
    expect(settings).toMatchObject({ EXPIRY_ALERT_DAYS: 5, DEAD_STOCK_DAYS: 30 });
  });

  it.each([
    ['a misspelt setting name', { EXPIRY_DAYS: 5 }],
    ['a value out of range', { DISCOUNT_LIMIT_STAFF_PERCENT: 101 }],
    ['no settings at all', {}],
  ])('rejects %s with 400', async (_description, changes) => {
    const { client } = await createClientFor(app, Role.OWNER);

    const response = await client.put('/api/settings').send(changes);

    expect(response.status).toBe(400);
  });
});
