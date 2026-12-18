import { prisma } from '../../src/backend/config/database';
import { env } from '../../src/backend/config/env';

const TEST_DATABASE_SUFFIX = '_test';

// Safety net: wiping tables is only ever allowed on a database whose name ends in "_test",
// so a configuration mistake can never empty the development or production database.
function ensureTestDatabase(): void {
  const databaseName = new URL(env.DATABASE_URL).pathname.slice(1);
  if (!databaseName.endsWith(TEST_DATABASE_SUFFIX)) {
    throw new Error(
      `Refusing to reset "${databaseName}": tests may only use a *${TEST_DATABASE_SUFFIX} database`,
    );
  }
}

// Empties every table (except Prisma's migration history) so each test starts from a known state.
export async function resetDatabase(): Promise<void> {
  ensureTestDatabase();
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const tableList = tables.map(({ tablename }) => `"public"."${tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tableList} RESTART IDENTITY CASCADE`);
}
