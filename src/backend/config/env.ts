import path from 'path';
import dotenv from 'dotenv';
import { z } from 'zod';

// Tests read .env.test (separate database); everything else reads .env.
const envFile = process.env.NODE_ENV === 'test' ? '.env.test' : '.env';
dotenv.config({ path: path.resolve(process.cwd(), envFile), quiet: true });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.url(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^\d+[smhd]$/, 'Use a duration like 30m, 8h or 7d')
    .default('8h'),
  // Lower rounds make tests fast; production keeps the secure default.
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),
  // Caps login attempts per IP, so one caller cannot brute-force or keep an account locked.
  LOGIN_RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().positive().default(15),
  LOGIN_RATE_LIMIT_MAX_ATTEMPTS: z.coerce.number().int().positive().default(10),
  // A large sale (up to 100 items, several queries each) can outlast Prisma's 5s default and be
  // rolled back; these raise the ceiling for a write transaction and stay tunable per environment.
  TRANSACTION_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
  TRANSACTION_MAX_WAIT_MS: z.coerce.number().int().positive().default(5_000),
  SEED_OWNER_USERNAME: z.string().min(3).optional(),
  SEED_OWNER_PASSWORD: z.string().min(8).optional(),
  SEED_OWNER_NAME: z.string().min(1).optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const problems = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  // Fail fast: the app must not start with a broken configuration.
  throw new Error(`Invalid environment configuration (${envFile}):\n${problems}`);
}

export const env = parsed.data;
export type Env = typeof env;
