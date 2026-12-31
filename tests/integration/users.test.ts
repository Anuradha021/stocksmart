import request from 'supertest';
import { Role } from '@prisma/client';
import { createApp } from '../../src/app';
import { disconnectDatabase, prisma } from '../../src/backend/config/database';
import { AuditAction } from '../../src/backend/constants/auditActions';
import { ConflictError } from '../../src/backend/errors/AppError';
import { PrismaUserRepository } from '../../src/backend/repositories/user.repository';
import { resetDatabase } from '../helpers/database';
import { TEST_PASSWORD, createOwnerAndLogIn, createUserAndLogIn } from '../helpers/users';

const app = createApp();
const NEW_STAFF = {
  username: 'cashier1',
  name: 'Cashier One',
  role: 'STAFF',
  temporaryPassword: 'Temporary123',
};

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

function createUserAs(ownerToken: string, newUser: object = NEW_STAFF) {
  return request(app).post('/api/users').set('Authorization', `Bearer ${ownerToken}`).send(newUser);
}

function attemptLogin(username: string, password: string) {
  return request(app).post('/api/auth/login').send({ username, password });
}

describe('POST /api/users', () => {
  it.each(['MANAGER', 'STAFF', 'AUDITOR'])('lets the owner create a %s account', async (role) => {
    const { ownerToken } = await createOwnerAndLogIn(app);

    const response = await createUserAs(ownerToken, { ...NEW_STAFF, role });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ username: 'cashier1', role, mustChangePassword: true });
    expect(response.body).not.toHaveProperty('passwordHash');
  });

  it('refuses to create another OWNER with 400', async () => {
    const { ownerToken } = await createOwnerAndLogIn(app);

    const response = await createUserAs(ownerToken, { ...NEW_STAFF, role: 'OWNER' });

    expect(response.status).toBe(400);
  });

  it('rejects a duplicate username with 409', async () => {
    const { ownerToken } = await createOwnerAndLogIn(app);
    await createUserAs(ownerToken);

    const response = await createUserAs(ownerToken);

    expect(response.status).toBe(409);
  });

  // Covers the race the service's own pre-check cannot: when two creates both pass the check, the
  // database's unique index rejects the second, and the repository turns that into a 409, not a 500.
  it('turns the database duplicate-username constraint into a ConflictError', async () => {
    const userRepository = new PrismaUserRepository(prisma);
    const record = { name: 'Cashier One', username: 'cashier1', passwordHash: 'hash', role: Role.STAFF };
    await userRepository.create(record);

    await expect(userRepository.create(record)).rejects.toBeInstanceOf(ConflictError);
  });

  it('lets the new user log in with the temporary password', async () => {
    const { ownerToken } = await createOwnerAndLogIn(app);
    await createUserAs(ownerToken);

    const response = await attemptLogin('cashier1', NEW_STAFF.temporaryPassword);

    expect(response.status).toBe(200);
    expect(response.body.mustChangePassword).toBe(true);
  });
});

describe('Access to user management', () => {
  it.each([Role.STAFF, Role.MANAGER, Role.AUDITOR])('S5: rejects a %s with 403', async (role) => {
    const { token } = await createUserAndLogIn(app, { username: 'someone', role });

    const response = await request(app).get('/api/users').set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });
});

describe('GET /api/users', () => {
  it('lists all accounts for the owner', async () => {
    const { ownerToken } = await createOwnerAndLogIn(app);
    await createUserAs(ownerToken);

    const response = await request(app).get('/api/users').set('Authorization', `Bearer ${ownerToken}`);

    expect(response.status).toBe(200);
    expect(response.body.map((user: { username: string }) => user.username)).toEqual(['owner1', 'cashier1']);
  });
});

describe('PUT /api/users/:id', () => {
  it('changes the role and stores old and new values in the audit log', async () => {
    const { ownerToken } = await createOwnerAndLogIn(app);
    const staff = await createUserAs(ownerToken);

    const response = await request(app)
      .put(`/api/users/${staff.body.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ role: 'MANAGER' });

    const auditEntry = await prisma.auditLog.findFirst({ where: { action: AuditAction.USER_UPDATED } });
    expect(response.status).toBe(200);
    expect(response.body.role).toBe('MANAGER');
    expect(auditEntry).toMatchObject({ oldValue: { role: 'STAFF' }, newValue: { role: 'MANAGER' } });
  });

  it('rejects an empty update with 400', async () => {
    const { ownerToken } = await createOwnerAndLogIn(app);
    const staff = await createUserAs(ownerToken);

    const response = await request(app)
      .put(`/api/users/${staff.body.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({});

    expect(response.status).toBe(400);
  });
});

describe('PATCH /api/users/:id/deactivate', () => {
  it("S4: rejects the deactivated user's existing token with 401", async () => {
    const { ownerToken } = await createOwnerAndLogIn(app);
    const { user: staff, token: staffToken } = await createUserAndLogIn(app, {
      username: 'cashier1',
      role: Role.STAFF,
    });

    const response = await request(app)
      .patch(`/api/users/${staff.id}/deactivate`)
      .set('Authorization', `Bearer ${ownerToken}`);
    const nextRequest = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${staffToken}`);

    expect(response.status).toBe(200);
    expect(response.body.isActive).toBe(false);
    expect(nextRequest.status).toBe(401);
  });

  it('stops the deactivated user from logging in', async () => {
    const { ownerToken } = await createOwnerAndLogIn(app);
    const staff = await createUserAs(ownerToken);

    await request(app)
      .patch(`/api/users/${staff.body.id}/deactivate`)
      .set('Authorization', `Bearer ${ownerToken}`);
    const login = await attemptLogin('cashier1', NEW_STAFF.temporaryPassword);

    expect(login.status).toBe(401);
  });

  it('refuses to deactivate the owner with 422', async () => {
    const { owner, ownerToken } = await createOwnerAndLogIn(app);

    const response = await request(app)
      .patch(`/api/users/${owner.id}/deactivate`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('OWNER_ACCOUNT_NOT_MANAGEABLE');
  });

  it('rejects an id that is not a UUID with 400', async () => {
    const { ownerToken } = await createOwnerAndLogIn(app);

    const response = await request(app)
      .patch('/api/users/not-a-uuid/deactivate')
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(response.status).toBe(400);
  });
});

describe('POST /api/users/:id/reset-password', () => {
  it('S6: makes the old password stop working and forces a change at next login', async () => {
    const { ownerToken } = await createOwnerAndLogIn(app);
    const { user: staff } = await createUserAndLogIn(app, { username: 'cashier1', role: Role.STAFF });

    const response = await request(app)
      .post(`/api/users/${staff.id}/reset-password`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ temporaryPassword: 'ResetPass789' });
    const oldPasswordLogin = await attemptLogin('cashier1', TEST_PASSWORD);
    const newPasswordLogin = await attemptLogin('cashier1', 'ResetPass789');

    expect(response.status).toBe(200);
    expect(oldPasswordLogin.status).toBe(401);
    expect(newPasswordLogin.status).toBe(200);
    expect(newPasswordLogin.body.mustChangePassword).toBe(true);
  });
});
