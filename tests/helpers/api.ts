import request from 'supertest';
import type { Express } from 'express';
import type { Role } from '@prisma/client';
import { createUserAndLogIn } from './users';

// A logged-in client: every request it sends carries that user's token.
export async function createClientFor(app: Express, role: Role) {
  const { user, token } = await createUserAndLogIn(app, { username: `${role.toLowerCase()}1`, role });
  return { user, client: request.agent(app).set('Authorization', `Bearer ${token}`) };
}
