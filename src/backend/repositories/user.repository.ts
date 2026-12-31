import type { PrismaClient, Role, User } from '@prisma/client';
import { rejectDuplicate } from './databaseErrors';

export type UserEntity = User;

export interface NewUserRecord {
  name: string;
  username: string;
  passwordHash: string;
  role: Role;
}

export interface UserProfileChanges {
  name?: string;
  role?: Role;
}

export interface PasswordUpdate {
  passwordHash: string;
  mustChangePassword: boolean;
}

// Lookups return null for "no such user": not finding a row is a normal answer here,
// and the service decides whether that is an error.
export interface IUserRepository {
  findById(id: string): Promise<UserEntity | null>;
  findByUsername(username: string): Promise<UserEntity | null>;
  findAll(): Promise<UserEntity[]>;
  /** Throws ConflictError when the username is already taken (the race-safe check). */
  create(record: NewUserRecord): Promise<UserEntity>;
  updateProfile(id: string, changes: UserProfileChanges): Promise<UserEntity>;
  /** Also clears any login lock and invalidates every token issued before the change. */
  updatePassword(id: string, update: PasswordUpdate): Promise<UserEntity>;
  /** Also invalidates every token issued before the change. */
  deactivate(id: string): Promise<UserEntity>;
  invalidateTokens(id: string): Promise<UserEntity>;
  /** Atomic increment, so two simultaneous wrong passwords both count. */
  incrementFailedLoginAttempts(id: string): Promise<UserEntity>;
  lockUntil(id: string, lockedUntil: Date): Promise<UserEntity>;
  clearFailedLogins(id: string): Promise<UserEntity>;
}

const INVALIDATE_TOKENS = { tokenVersion: { increment: 1 } };
const CLEAR_LOGIN_LOCK = { failedLoginAttempts: 0, lockedUntil: null };

export class PrismaUserRepository implements IUserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findById(id: string): Promise<UserEntity | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  findByUsername(username: string): Promise<UserEntity | null> {
    return this.prisma.user.findUnique({ where: { username } });
  }

  findAll(): Promise<UserEntity[]> {
    return this.prisma.user.findMany({ orderBy: { createdAt: 'asc' } });
  }

  create(record: NewUserRecord): Promise<UserEntity> {
    return rejectDuplicate(
      this.prisma.user.create({ data: record }),
      `Username "${record.username}" is already taken`,
    );
  }

  updateProfile(id: string, changes: UserProfileChanges): Promise<UserEntity> {
    return this.prisma.user.update({ where: { id }, data: changes });
  }

  updatePassword(id: string, update: PasswordUpdate): Promise<UserEntity> {
    return this.prisma.user.update({
      where: { id },
      data: { ...update, ...CLEAR_LOGIN_LOCK, ...INVALIDATE_TOKENS },
    });
  }

  deactivate(id: string): Promise<UserEntity> {
    return this.prisma.user.update({ where: { id }, data: { isActive: false, ...INVALIDATE_TOKENS } });
  }

  invalidateTokens(id: string): Promise<UserEntity> {
    return this.prisma.user.update({ where: { id }, data: INVALIDATE_TOKENS });
  }

  incrementFailedLoginAttempts(id: string): Promise<UserEntity> {
    return this.prisma.user.update({ where: { id }, data: { failedLoginAttempts: { increment: 1 } } });
  }

  // The counter restarts at zero, so after the lock expires the user gets a full set of attempts again.
  lockUntil(id: string, lockedUntil: Date): Promise<UserEntity> {
    return this.prisma.user.update({ where: { id }, data: { failedLoginAttempts: 0, lockedUntil } });
  }

  clearFailedLogins(id: string): Promise<UserEntity> {
    return this.prisma.user.update({ where: { id }, data: CLEAR_LOGIN_LOCK });
  }
}
