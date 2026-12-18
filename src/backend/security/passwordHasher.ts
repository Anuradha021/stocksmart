import bcrypt from 'bcrypt';

export interface IPasswordHasher {
  hash(plainPassword: string): Promise<string>;
  matches(plainPassword: string, passwordHash: string): Promise<boolean>;
}

export class BcryptPasswordHasher implements IPasswordHasher {
  constructor(private readonly saltRounds: number) {}

  hash(plainPassword: string): Promise<string> {
    return bcrypt.hash(plainPassword, this.saltRounds);
  }

  matches(plainPassword: string, passwordHash: string): Promise<boolean> {
    return bcrypt.compare(plainPassword, passwordHash);
  }
}
