import { randomUUID } from 'crypto';
import type {
  IUserRepository,
  NewUserRecord,
  PasswordUpdate,
  UserEntity,
  UserProfileChanges,
} from '../../../src/backend/repositories/user.repository';

export class InMemoryUserRepository implements IUserRepository {
  private readonly usersById = new Map<string, UserEntity>();

  async findById(id: string): Promise<UserEntity | null> {
    return this.usersById.get(id) ?? null;
  }

  async findByUsername(username: string): Promise<UserEntity | null> {
    return [...this.usersById.values()].find((user) => user.username === username) ?? null;
  }

  async findAll(): Promise<UserEntity[]> {
    return [...this.usersById.values()];
  }

  async create(record: NewUserRecord): Promise<UserEntity> {
    const now = new Date();
    const user: UserEntity = {
      id: randomUUID(),
      isActive: true,
      mustChangePassword: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      tokenVersion: 0,
      createdAt: now,
      updatedAt: now,
      ...record,
    };
    this.usersById.set(user.id, user);
    return user;
  }

  async updateProfile(id: string, changes: UserProfileChanges): Promise<UserEntity> {
    return this.applyChanges(id, changes);
  }

  async updatePassword(id: string, update: PasswordUpdate): Promise<UserEntity> {
    return this.applyChanges(id, {
      ...update,
      failedLoginAttempts: 0,
      lockedUntil: null,
      tokenVersion: this.requireUser(id).tokenVersion + 1,
    });
  }

  async deactivate(id: string): Promise<UserEntity> {
    return this.applyChanges(id, { isActive: false, tokenVersion: this.requireUser(id).tokenVersion + 1 });
  }

  async invalidateTokens(id: string): Promise<UserEntity> {
    return this.applyChanges(id, { tokenVersion: this.requireUser(id).tokenVersion + 1 });
  }

  async incrementFailedLoginAttempts(id: string): Promise<UserEntity> {
    return this.applyChanges(id, { failedLoginAttempts: this.requireUser(id).failedLoginAttempts + 1 });
  }

  async lockUntil(id: string, lockedUntil: Date): Promise<UserEntity> {
    return this.applyChanges(id, { failedLoginAttempts: 0, lockedUntil });
  }

  async clearFailedLogins(id: string): Promise<UserEntity> {
    return this.applyChanges(id, { failedLoginAttempts: 0, lockedUntil: null });
  }

  private applyChanges(id: string, changes: Partial<UserEntity>): UserEntity {
    const updatedUser = { ...this.requireUser(id), ...changes, updatedAt: new Date() };
    this.usersById.set(id, updatedUser);
    return updatedUser;
  }

  private requireUser(id: string): UserEntity {
    const user = this.usersById.get(id);
    if (!user) throw new Error(`Test setup error: no user ${id}`);
    return user;
  }
}
