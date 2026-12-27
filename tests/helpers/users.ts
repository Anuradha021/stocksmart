import request from 'supertest';
import type { Express } from 'express';
import { Role, type User } from '@prisma/client';
import { prisma } from '../../src/backend/config/database';
import { env } from '../../src/backend/config/env';
import { BcryptPasswordHasher } from '../../src/backend/security/passwordHasher';

export const TEST_PASSWORD = 'Password123';

interface TestUserOptions {
  username: string;
  role: Role;
  mustChangePassword?: boolean;
}

export async function createTestUser(options: TestUserOptions): Promise<User> {
  return prisma.user.create({
    data: {
      name: `${options.username} (test)`,
      username: options.username,
      passwordHash: await new BcryptPasswordHasher(env.BCRYPT_SALT_ROUNDS).hash(TEST_PASSWORD),
      role: options.role,
      mustChangePassword: options.mustChangePassword ?? false,
    },
  });
}

export async function logIn(app: Express, username: string, password = TEST_PASSWORD): Promise<string> {
  const response = await request(app).post('/api/auth/login').send({ username, password });
  if (response.status !== 200) throw new Error(`Test login failed for ${username}: ${response.status}`);
  return response.body.token;
}

export async function createUserAndLogIn(
  app: Express,
  options: TestUserOptions,
): Promise<{ user: User; token: string }> {
  const user = await createTestUser(options);
  return { user, token: await logIn(app, options.username) };
}

export async function createOwnerAndLogIn(app: Express): Promise<{ owner: User; ownerToken: string }> {
  const { user, token } = await createUserAndLogIn(app, { username: 'owner1', role: Role.OWNER });
  return { owner: user, ownerToken: token };
}
