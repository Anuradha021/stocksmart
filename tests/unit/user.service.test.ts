import { Role } from '@prisma/client';
import { UserService } from '../../src/backend/services/user.service';
import { AuditLogService } from '../../src/backend/services/auditLog.service';
import { AuditAction } from '../../src/backend/constants/auditActions';
import { ErrorCode } from '../../src/backend/constants/errorCodes';
import { ConflictError, NotFoundError } from '../../src/backend/errors/AppError';
import type { CreateUserDto } from '../../src/backend/dto/user.dto';
import { InMemoryUserRepository } from './fakes/InMemoryUserRepository';
import { InMemoryAuditLogRepository } from './fakes/InMemoryAuditLogRepository';
import { FakePasswordHasher } from './fakes/FakePasswordHasher';

const NEW_STAFF: CreateUserDto = {
  username: 'cashier1',
  name: 'Cashier One',
  role: Role.STAFF,
  temporaryPassword: 'Temporary123',
};
const UNKNOWN_ID = '00000000-0000-0000-0000-000000000000';

async function buildUserService() {
  const userRepository = new InMemoryUserRepository();
  const auditLogRepository = new InMemoryAuditLogRepository();
  const userService = new UserService(
    userRepository,
    new FakePasswordHasher(),
    new AuditLogService(auditLogRepository),
  );
  const owner = await userRepository.create({
    name: 'Shop Owner',
    username: 'owner1',
    passwordHash: 'hashed:Password123',
    role: Role.OWNER,
  });
  return { userService, userRepository, auditLogRepository, owner };
}

describe('UserService.createUser', () => {
  it.each([Role.MANAGER, Role.STAFF, Role.AUDITOR] as const)(
    'creates a %s account that must change its password at first login',
    async (role) => {
      const { userService, owner } = await buildUserService();

      const user = await userService.createUser(owner.id, { ...NEW_STAFF, role });

      expect(user).toMatchObject({ username: 'cashier1', role, mustChangePassword: true });
    },
  );

  it('stores only the hashed password', async () => {
    const { userService, userRepository, owner } = await buildUserService();

    const user = await userService.createUser(owner.id, NEW_STAFF);

    expect((await userRepository.findById(user.id))?.passwordHash).toBe('hashed:Temporary123');
  });

  it('rejects a username that is already taken', async () => {
    const { userService, owner } = await buildUserService();
    await userService.createUser(owner.id, NEW_STAFF);

    await expect(userService.createUser(owner.id, NEW_STAFF)).rejects.toThrow(ConflictError);
  });

  it('records who created the account and with which role', async () => {
    const { userService, auditLogRepository, owner } = await buildUserService();

    const user = await userService.createUser(owner.id, NEW_STAFF);

    expect(auditLogRepository.entries).toContainEqual(
      expect.objectContaining({
        userId: owner.id,
        action: AuditAction.USER_CREATED,
        entityId: user.id,
        newValue: expect.objectContaining({ role: Role.STAFF }),
      }),
    );
  });
});

describe('UserService.updateUser', () => {
  it('changes the role and records the old and new values', async () => {
    const { userService, auditLogRepository, owner } = await buildUserService();
    const staff = await userService.createUser(owner.id, NEW_STAFF);

    const updated = await userService.updateUser(owner.id, staff.id, { role: Role.MANAGER });

    expect(updated.role).toBe(Role.MANAGER);
    expect(auditLogRepository.entries).toContainEqual(
      expect.objectContaining({
        action: AuditAction.USER_UPDATED,
        oldValue: { name: 'Cashier One', role: Role.STAFF },
        newValue: { name: 'Cashier One', role: Role.MANAGER },
      }),
    );
  });

  it('refuses to change an owner account', async () => {
    const { userService, owner } = await buildUserService();

    await expect(userService.updateUser(owner.id, owner.id, { name: 'New Name' })).rejects.toMatchObject({
      code: ErrorCode.OWNER_ACCOUNT_NOT_MANAGEABLE,
    });
  });
});

describe('UserService.deactivateUser', () => {
  it('deactivates a non-owner account', async () => {
    const { userService, owner } = await buildUserService();
    const staff = await userService.createUser(owner.id, NEW_STAFF);

    const deactivated = await userService.deactivateUser(owner.id, staff.id);

    expect(deactivated.isActive).toBe(false);
  });

  it('refuses to deactivate an owner account', async () => {
    const { userService, owner } = await buildUserService();

    await expect(userService.deactivateUser(owner.id, owner.id)).rejects.toMatchObject({
      code: ErrorCode.OWNER_ACCOUNT_NOT_MANAGEABLE,
    });
  });

  it('refuses to deactivate an account twice', async () => {
    const { userService, owner } = await buildUserService();
    const staff = await userService.createUser(owner.id, NEW_STAFF);
    await userService.deactivateUser(owner.id, staff.id);

    await expect(userService.deactivateUser(owner.id, staff.id)).rejects.toMatchObject({
      code: ErrorCode.USER_ALREADY_INACTIVE,
    });
  });

  it('reports an unknown user as not found', async () => {
    const { userService, owner } = await buildUserService();

    await expect(userService.deactivateUser(owner.id, UNKNOWN_ID)).rejects.toThrow(NotFoundError);
  });
});

describe('UserService.resetUserPassword', () => {
  it('S6: sets the temporary password and forces a change at next login', async () => {
    const { userService, userRepository, owner } = await buildUserService();
    const staff = await userService.createUser(owner.id, NEW_STAFF);

    const reset = await userService.resetUserPassword(owner.id, staff.id, {
      temporaryPassword: 'Another456',
    });

    expect(reset.mustChangePassword).toBe(true);
    expect((await userRepository.findById(staff.id))?.passwordHash).toBe('hashed:Another456');
  });

  it('unlocks an account that was locked by failed logins', async () => {
    const { userService, userRepository, owner } = await buildUserService();
    const staff = await userService.createUser(owner.id, NEW_STAFF);
    await userRepository.lockUntil(staff.id, new Date('2099-01-01'));

    const reset = await userService.resetUserPassword(owner.id, staff.id, {
      temporaryPassword: 'Another456',
    });

    expect(reset.lockedUntil).toBeNull();
  });

  it('logs the user out of existing sessions', async () => {
    const { userService, userRepository, owner } = await buildUserService();
    const staff = await userService.createUser(owner.id, NEW_STAFF);

    await userService.resetUserPassword(owner.id, staff.id, { temporaryPassword: 'Another456' });

    expect((await userRepository.findById(staff.id))?.tokenVersion).toBe(1);
  });
});
