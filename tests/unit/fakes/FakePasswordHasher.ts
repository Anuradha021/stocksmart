import type { IPasswordHasher } from '../../../src/backend/security/passwordHasher';

// Real bcrypt is slow on purpose; unit tests only need "hash" and "matches" to agree.
export class FakePasswordHasher implements IPasswordHasher {
  // Counts the dummy comparisons, so a test can prove an unknown login still does the work.
  dummyComparisons = 0;

  async hash(plainPassword: string): Promise<string> {
    return `hashed:${plainPassword}`;
  }

  async matches(plainPassword: string, passwordHash: string): Promise<boolean> {
    return passwordHash === `hashed:${plainPassword}`;
  }

  async matchesDummy(_plainPassword: string): Promise<boolean> {
    this.dummyComparisons++;
    return false;
  }
}
