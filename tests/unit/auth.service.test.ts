import { Role } from '@prisma/client';
import { AuthService } from '../../src/backend/services/auth.service';
import { AuditLogService } from '../../src/backend/services/auditLog.service';
import { JwtTokenService } from '../../src/backend/security/tokenService';
import { AuditAction } from '../../src/backend/constants/auditActions';
import { ErrorCode } from '../../src/backend/constants/errorCodes';
import { SettingKey } from '../../src/backend/constants/settings';
import { BusinessRuleError, UnauthorizedError } from '../../src/backend/errors/AppError';
import { InMemoryUserRepository } from './fakes/InMemoryUserRepository';
import { InMemoryAuditLogRepository } from './fakes/InMemoryAuditLogRepository';
import { buildSettingService } from './fakes/buildSettingService';
import { InMemorySettingRepository } from './fakes/InMemorySettingRepository';
import { FakePasswordHasher } from './fakes/FakePasswordHasher';
import { FakeClock } from './fakes/FakeClock';

const PASSWORD = 'Password123';
const WRONG_PASSWORD = 'WrongPassword1';
const NEW_PASSWORD = 'NewPassword456';
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

function buildAuthService() {
  const userRepository = new InMemoryUserRepository();
  const auditLogRepository = new InMemoryAuditLogRepository();
  const clock = new FakeClock();
  const passwordHasher = new FakePasswordHasher();
  const authService = new AuthService({
    userRepository,
    passwordHasher,
    tokenService: new JwtTokenService('unit-test-secret-that-is-at-least-32-chars', '1h'),
    auditLogService: new AuditLogService(auditLogRepository),
    settingService: buildSettingService(),
    clock,
  });
  return { authService, userRepository, auditLogRepository, passwordHasher, clock };
}

async function createUser(userRepository: InMemoryUserRepository) {
  return userRepository.create({
    name: 'Cashier One',
    username: 'cashier1',
    passwordHash: `hashed:${PASSWORD}`,
    role: Role.STAFF,
  });
}

async function failLogins(authService: AuthService, times: number) {
  for (let attempt = 0; attempt < times; attempt++) {
    await authService.login({ username: 'cashier1', password: WRONG_PASSWORD }).catch(() => undefined);
  }
}

describe('AuthService.login', () => {
  it('S1: returns a token and the user without secret fields', async () => {
    const { authService, userRepository } = buildAuthService();
    await createUser(userRepository);

    const result = await authService.login({ username: 'cashier1', password: PASSWORD });

    expect(result.token).toEqual(expect.any(String));
    expect(result.user).toMatchObject({ username: 'cashier1', role: Role.STAFF });
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(result.user).not.toHaveProperty('tokenVersion');
  });

  it('S3: tells the client a password change is required for a new account', async () => {
    const { authService, userRepository } = buildAuthService();
    await createUser(userRepository);

    const result = await authService.login({ username: 'cashier1', password: PASSWORD });

    expect(result.mustChangePassword).toBe(true);
  });

  it.each([
    ['an unknown username', 'nobody', PASSWORD],
    ['a wrong password', 'cashier1', WRONG_PASSWORD],
  ])('rejects %s with the same generic message', async (_case, username, password) => {
    const { authService, userRepository } = buildAuthService();
    await createUser(userRepository);

    await expect(authService.login({ username, password })).rejects.toThrow(
      new UnauthorizedError('Invalid username or password'),
    );
  });

  it('rejects a deactivated user even with the correct password', async () => {
    const { authService, userRepository } = buildAuthService();
    const user = await createUser(userRepository);
    await userRepository.deactivate(user.id);

    await expect(authService.login({ username: 'cashier1', password: PASSWORD })).rejects.toThrow(
      UnauthorizedError,
    );
  });

  it('records successful and failed logins in the audit log', async () => {
    const { authService, userRepository, auditLogRepository } = buildAuthService();
    await createUser(userRepository);

    await authService.login({ username: 'cashier1', password: PASSWORD });
    await failLogins(authService, 1);

    expect(auditLogRepository.actions()).toEqual([AuditAction.LOGIN_SUCCESS, AuditAction.LOGIN_FAILED]);
  });
});

describe('AuthService.login account lock', () => {
  it('S2: locks the account on the fifth wrong password in a row', async () => {
    const { authService, userRepository } = buildAuthService();
    const user = await createUser(userRepository);

    await failLogins(authService, MAX_FAILED_ATTEMPTS);

    expect((await userRepository.findById(user.id))?.lockedUntil).not.toBeNull();
  });

  it('S2: rejects even the correct password while the account is locked, with the generic 401', async () => {
    const { authService, userRepository, clock } = buildAuthService();
    await createUser(userRepository);
    await failLogins(authService, MAX_FAILED_ATTEMPTS);
    clock.advanceMinutes(LOCK_MINUTES - 1);

    // A correct password would otherwise succeed, so a rejection here proves the lock holds; the
    // generic UnauthorizedError keeps the lock from being distinguishable from a wrong password.
    await expect(authService.login({ username: 'cashier1', password: PASSWORD })).rejects.toThrow(
      UnauthorizedError,
    );
  });

  it('S2: allows login again once the 15-minute lock has passed', async () => {
    const { authService, userRepository, clock } = buildAuthService();
    await createUser(userRepository);
    await failLogins(authService, MAX_FAILED_ATTEMPTS);
    clock.advanceMinutes(LOCK_MINUTES);

    await expect(authService.login({ username: 'cashier1', password: PASSWORD })).resolves.toHaveProperty(
      'token',
    );
  });

  it('starts counting from zero again after a successful login', async () => {
    const { authService, userRepository } = buildAuthService();
    const user = await createUser(userRepository);
    await failLogins(authService, MAX_FAILED_ATTEMPTS - 1);

    await authService.login({ username: 'cashier1', password: PASSWORD });

    expect((await userRepository.findById(user.id))?.failedLoginAttempts).toBe(0);
  });

  it('uses the lock threshold from settings, not a hard-coded number', async () => {
    const settingRepository = new InMemorySettingRepository();
    settingRepository.set(SettingKey.MAX_FAILED_LOGIN_ATTEMPTS, '2');
    const userRepository = new InMemoryUserRepository();
    const authService = new AuthService({
      userRepository,
      passwordHasher: new FakePasswordHasher(),
      tokenService: new JwtTokenService('unit-test-secret-that-is-at-least-32-chars', '1h'),
      auditLogService: new AuditLogService(new InMemoryAuditLogRepository()),
      settingService: buildSettingService(settingRepository),
      clock: new FakeClock(),
    });
    const user = await createUser(userRepository);

    await failLogins(authService, 2);

    expect((await userRepository.findById(user.id))?.lockedUntil).not.toBeNull();
  });

  it('spends a password comparison even for an unknown username, to hide that it is missing', async () => {
    const { authService, passwordHasher } = buildAuthService();

    await expect(
      authService.login({ username: 'ghost', password: WRONG_PASSWORD }),
    ).rejects.toThrow(UnauthorizedError);
    expect(passwordHasher.dummyComparisons).toBe(1);
  });
});

describe('AuthService.authenticateToken', () => {
  it('accepts a freshly issued token', async () => {
    const { authService, userRepository } = buildAuthService();
    const user = await createUser(userRepository);
    const { token } = await authService.login({ username: 'cashier1', password: PASSWORD });

    await expect(authService.authenticateToken(token)).resolves.toEqual({
      id: user.id,
      role: Role.STAFF,
      mustChangePassword: true,
    });
  });

  it('rejects a token issued before logout', async () => {
    const { authService, userRepository } = buildAuthService();
    const user = await createUser(userRepository);
    const { token } = await authService.login({ username: 'cashier1', password: PASSWORD });

    await authService.logout(user.id);

    await expect(authService.authenticateToken(token)).rejects.toThrow(UnauthorizedError);
  });

  it('S4: rejects the token of a user who was deactivated after logging in', async () => {
    const { authService, userRepository } = buildAuthService();
    const user = await createUser(userRepository);
    const { token } = await authService.login({ username: 'cashier1', password: PASSWORD });

    await userRepository.deactivate(user.id);

    await expect(authService.authenticateToken(token)).rejects.toThrow(UnauthorizedError);
  });

  it('reflects a role change on the very next request', async () => {
    const { authService, userRepository } = buildAuthService();
    const user = await createUser(userRepository);
    const { token } = await authService.login({ username: 'cashier1', password: PASSWORD });

    await userRepository.updateProfile(user.id, { role: Role.MANAGER });

    await expect(authService.authenticateToken(token)).resolves.toMatchObject({ role: Role.MANAGER });
  });

  it('rejects a tampered token', async () => {
    const { authService } = buildAuthService();

    await expect(authService.authenticateToken('not.a.real-token')).rejects.toThrow(UnauthorizedError);
  });
});

describe('AuthService.changePassword', () => {
  it('rejects an incorrect current password', async () => {
    const { authService, userRepository } = buildAuthService();
    const user = await createUser(userRepository);

    await expect(
      authService.changePassword(user.id, { currentPassword: WRONG_PASSWORD, newPassword: NEW_PASSWORD }),
    ).rejects.toThrow(new UnauthorizedError('Current password is incorrect'));
  });

  it('rejects reusing the current password', async () => {
    const { authService, userRepository } = buildAuthService();
    const user = await createUser(userRepository);

    const attempt = authService.changePassword(user.id, { currentPassword: PASSWORD, newPassword: PASSWORD });

    await expect(attempt).rejects.toThrow(BusinessRuleError);
    await expect(attempt).rejects.toMatchObject({ code: ErrorCode.SAME_PASSWORD });
  });

  it('S3: clears the forced-change flag and lets the user log in with the new password', async () => {
    const { authService, userRepository } = buildAuthService();
    const user = await createUser(userRepository);

    await authService.changePassword(user.id, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
    const result = await authService.login({ username: 'cashier1', password: NEW_PASSWORD });

    expect(result.mustChangePassword).toBe(false);
  });

  it('returns a new working token and invalidates the old one', async () => {
    const { authService, userRepository } = buildAuthService();
    const user = await createUser(userRepository);
    const { token: oldToken } = await authService.login({ username: 'cashier1', password: PASSWORD });

    const { token: newToken } = await authService.changePassword(user.id, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });

    await expect(authService.authenticateToken(newToken)).resolves.toMatchObject({ id: user.id });
    await expect(authService.authenticateToken(oldToken)).rejects.toThrow(UnauthorizedError);
  });
});
