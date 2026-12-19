import { Role } from '@prisma/client';
import { createApp } from '../../src/app';
import { disconnectDatabase, prisma } from '../../src/backend/config/database';
import { createClientFor } from '../helpers/api';
import { resetDatabase } from '../helpers/database';

const app = createApp();

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

function recordProductUpdateAt(createdAt: Date, entityId = 'product-1') {
  return prisma.auditLog.create({
    data: { action: 'PRODUCT_UPDATED', entity: 'PRODUCT', entityId, createdAt },
  });
}

describe('GET /api/audit-logs', () => {
  it.each([
    [Role.OWNER, 200],
    [Role.AUDITOR, 200],
    [Role.MANAGER, 403],
    [Role.STAFF, 403],
  ])('answers a %s with %d', async (role, expectedStatus) => {
    const { client } = await createClientFor(app, role);

    const response = await client.get('/api/audit-logs');

    expect(response.status).toBe(expectedStatus);
  });

  it('finds what one user did, with their username', async () => {
    const { user: owner, client } = await createClientFor(app, Role.OWNER);
    await createClientFor(app, Role.STAFF);

    const response = await client.get(`/api/audit-logs?userId=${owner.id}`);

    expect(response.body.totalEntries).toBe(1);
    expect(response.body.entries[0]).toMatchObject({
      action: 'LOGIN_SUCCESS',
      user: { id: owner.id, username: 'owner1' },
    });
  });

  it('finds the entries of one kind of record', async () => {
    const { client } = await createClientFor(app, Role.AUDITOR);
    await recordProductUpdateAt(new Date());

    const response = await client.get('/api/audit-logs?entity=PRODUCT');

    expect(response.body.entries).toEqual([expect.objectContaining({ entity: 'PRODUCT' })]);
  });

  it('includes the whole last day and nothing after it', async () => {
    const { client } = await createClientFor(app, Role.AUDITOR);
    await recordProductUpdateAt(new Date(2026, 0, 9, 23, 59), 'the day before');
    await recordProductUpdateAt(new Date(2026, 0, 10, 0, 0), 'first minute');
    await recordProductUpdateAt(new Date(2026, 0, 11, 23, 59), 'last minute');
    await recordProductUpdateAt(new Date(2026, 0, 12, 0, 0), 'the day after');

    const response = await client.get('/api/audit-logs?from=2026-01-10&to=2026-01-11');

    expect(response.body.entries.map((entry: { entityId: string }) => entry.entityId)).toEqual([
      'last minute',
      'first minute',
    ]);
  });

  it('returns one page at a time, newest first', async () => {
    const { client } = await createClientFor(app, Role.AUDITOR);
    await recordProductUpdateAt(new Date(2026, 0, 1), 'oldest');
    await recordProductUpdateAt(new Date(2026, 0, 2), 'middle');
    await recordProductUpdateAt(new Date(2026, 0, 3), 'newest');

    const response = await client.get('/api/audit-logs?entity=PRODUCT&page=2&pageSize=2');

    expect(response.body).toMatchObject({ page: 2, pageSize: 2, totalEntries: 3 });
    expect(response.body.entries).toEqual([expect.objectContaining({ entityId: 'oldest' })]);
  });

  it.each(['from=2026-01-11&to=2026-01-10', 'from=yesterday', 'entity=SPACESHIP', 'pageSize=100000'])(
    'rejects %s with 400',
    async (query) => {
      const { client } = await createClientFor(app, Role.AUDITOR);

      const response = await client.get(`/api/audit-logs?${query}`);

      expect(response.status).toBe(400);
    },
  );
});
