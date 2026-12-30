import request from 'supertest';
import { Role } from '@prisma/client';
import { createApp } from '../../src/app';
import { disconnectDatabase, prisma } from '../../src/backend/config/database';
import { AuditAction } from '../../src/backend/constants/auditActions';
import { resetDatabase } from '../helpers/database';
import { TEST_PASSWORD, createTestUser, createUserAndLogIn, logIn } from '../helpers/users';

const app = createApp();
const NEW_PASSWORD = 'BrandNew456';
const WRONG_PASSWORD = 'WrongPassword1';
const MAX_FAILED_ATTEMPTS = 5;

beforeEach(resetDatabase);
afterAll(disconnectDatabase);

function attemptLogin(username: string, password: string) {
  return request(app).post('/api/auth/login').send({ username, password });
}

describe('POST /api/auth/login', () => {
  it('S1: returns a token and the user profile for valid credentials', async () => {
    await createTestUser({ username: 'cashier1', role: Role.STAFF });

    const response = await attemptLogin('cashier1', TEST_PASSWORD);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      token: expect.any(String),
      mustChangePassword: false,
      user: { username: 'cashier1', role: 'STAFF' },
    });
    expect(response.body.user).not.toHaveProperty('passwordHash');
  });

  it('treats the username as case-insensitive', async () => {
    await createTestUser({ username: 'cashier1', role: Role.STAFF });

    const response = await attemptLogin('Cashier1', TEST_PASSWORD);

    expect(response.status).toBe(200);
  });

  it('rejects a wrong password with 401', async () => {
    await createTestUser({ username: 'cashier1', role: Role.STAFF });

    const response = await attemptLogin('cashier1', WRONG_PASSWORD);

    expect(response.status).toBe(401);
    expect(response.body.error.message).toBe('Invalid username or password');
  });

  it('rejects a missing password with 400', async () => {
    const response = await request(app).post('/api/auth/login').send({ username: 'cashier1' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('writes the login to the audit log', async () => {
    const user = await createTestUser({ username: 'cashier1', role: Role.STAFF });

    await logIn(app, 'cashier1');

    const auditEntry = await prisma.auditLog.findFirst({ where: { userId: user.id } });
    expect(auditEntry?.action).toBe(AuditAction.LOGIN_SUCCESS);
  });
});

describe('Account lock after repeated failures', () => {
  it('S2: locks the account after five wrong passwords and rejects the correct one afterwards', async () => {
    const user = await createTestUser({ username: 'cashier1', role: Role.STAFF });
    for (let attempt = 1; attempt < MAX_FAILED_ATTEMPTS; attempt++) {
      await attemptLogin('cashier1', WRONG_PASSWORD);
    }

    const fifthAttempt = await attemptLogin('cashier1', WRONG_PASSWORD);
    const correctPassword = await attemptLogin('cashier1', TEST_PASSWORD);

    // The lock answers with the same generic 401 as a wrong password, so it reveals nothing; the
    // rejection of the correct password and the stored lock prove the account really is locked.
    expect(fifthAttempt.status).toBe(401);
    expect(correctPassword.status).toBe(401);
    expect(correctPassword.body.error.message).toBe('Invalid username or password');
    const lockedUser = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(lockedUser.lockedUntil).not.toBeNull();
  });

  it('answers an unknown username and a wrong password with the identical 401, to prevent enumeration', async () => {
    await createTestUser({ username: 'cashier1', role: Role.STAFF });

    const unknownUser = await attemptLogin('ghost', WRONG_PASSWORD);
    const wrongPassword = await attemptLogin('cashier1', WRONG_PASSWORD);

    expect(unknownUser.status).toBe(401);
    expect(wrongPassword.status).toBe(401);
    expect(unknownUser.body.error).toEqual(wrongPassword.body.error);
  });
});

describe('Protected routes', () => {
  it('reject a request without a token', async () => {
    const response = await request(app).get('/api/auth/me');

    expect(response.status).toBe(401);
  });

  it('accept a request with a valid token', async () => {
    const { token } = await createUserAndLogIn(app, { username: 'cashier1', role: Role.STAFF });

    const response = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.username).toBe('cashier1');
  });
});

describe('Forced password change on first login', () => {
  it('S3: blocks other endpoints until the password is changed', async () => {
    const { token } = await createUserAndLogIn(app, {
      username: 'owner1',
      role: Role.OWNER,
      mustChangePassword: true,
    });

    const response = await request(app).get('/api/users').set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');
  });

  it('S3: unlocks the endpoints with the token returned by change-password', async () => {
    const { token: firstToken } = await createUserAndLogIn(app, {
      username: 'owner1',
      role: Role.OWNER,
      mustChangePassword: true,
    });

    const change = await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${firstToken}`)
      .send({ currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD });
    const response = await request(app).get('/api/users').set('Authorization', `Bearer ${change.body.token}`);

    expect(change.status).toBe(200);
    expect(response.status).toBe(200);
  });

  it('rejects a weak new password with 400', async () => {
    const { token } = await createUserAndLogIn(app, {
      username: 'owner1',
      role: Role.OWNER,
      mustChangePassword: true,
    });

    const response = await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: TEST_PASSWORD, newPassword: 'short' });

    expect(response.status).toBe(400);
  });
});

describe('POST /api/auth/logout', () => {
  it('makes the token unusable afterwards', async () => {
    const { token } = await createUserAndLogIn(app, { username: 'cashier1', role: Role.STAFF });

    const logout = await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${token}`);
    const afterLogout = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);

    expect(logout.status).toBe(204);
    expect(afterLogout.status).toBe(401);
  });
});
