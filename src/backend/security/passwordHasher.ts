import bcrypt from 'bcrypt';

const UNUSED_DUMMY_PASSWORD = 'password-that-matches-no-account';

export interface IPasswordHasher {
  hash(plainPassword: string): Promise<string>;
  matches(plainPassword: string, passwordHash: string): Promise<boolean>;
  /**
   * Spends the same time as a real comparison but always fails, so that a login for an unknown
   * username takes as long as one for a real account and cannot be told apart by its timing.
   */
  matchesDummy(plainPassword: string): Promise<boolean>;
}

export class BcryptPasswordHasher implements IPasswordHasher {
  // Hashed once at the configured cost, then reused, so the dummy comparison matches real timing.
  private dummyHash?: Promise<string>;

  constructor(private readonly saltRounds: number) {}

  hash(plainPassword: string): Promise<string> {
    return bcrypt.hash(plainPassword, this.saltRounds);
  }

  matches(plainPassword: string, passwordHash: string): Promise<boolean> {
    return bcrypt.compare(plainPassword, passwordHash);
  }

  matchesDummy(plainPassword: string): Promise<boolean> {
    this.dummyHash ??= bcrypt.hash(UNUSED_DUMMY_PASSWORD, this.saltRounds);
    return this.dummyHash.then((hash) => bcrypt.compare(plainPassword, hash));
  }
}
