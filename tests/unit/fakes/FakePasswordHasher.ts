import type { IPasswordHasher } from '../../../src/backend/security/passwordHasher';

// Real bcrypt is slow on purpose; unit tests only need "hash" and "matches" to agree.
export class FakePasswordHasher implements IPasswordHasher {
  async hash(plainPassword: string): Promise<string> {
    return `hashed:${plainPassword}`;
  }

  async matches(plainPassword: string, passwordHash: string): Promise<boolean> {
    return passwordHash === `hashed:${plainPassword}`;
  }
}
