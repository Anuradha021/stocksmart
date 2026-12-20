import { PrismaClient, type Prisma } from '@prisma/client';
import { env } from './env';

// What a repository needs: either the shared client or the client of one open transaction.
export type DatabaseClient = Prisma.TransactionClient;

// One shared client for the whole app: each PrismaClient opens its own connection pool,
// so creating one per request would quickly exhaust database connections.
export const prisma = new PrismaClient({
  datasources: { db: { url: env.DATABASE_URL } },
  log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

// Deliberately returns false instead of throwing: callers (health check, startup)
// need to report "database down", not crash.
export async function isDatabaseReachable(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
