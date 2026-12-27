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

interface ForeignKey {
  childTable: string;
  parentTable: string;
}

// Empties every table (except Prisma's migration history) so each test starts from a known state.
// DELETE is used instead of TRUNCATE: on these tiny tables it is about 25 times faster, and
// TRUNCATE was slow enough to hit Jest's 5-second limit on a busy machine.
export async function resetDatabase(): Promise<void> {
  ensureTestDatabase();
  const tables = await prisma.$queryRaw<{ tableName: string }[]>`
    SELECT tablename AS "tableName" FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const foreignKeys = await prisma.$queryRaw<ForeignKey[]>`
    SELECT child.relname AS "childTable", parent.relname AS "parentTable"
    FROM pg_constraint
    JOIN pg_class child ON child.oid = pg_constraint.conrelid
    JOIN pg_class parent ON parent.oid = pg_constraint.confrelid
    WHERE pg_constraint.contype = 'f' AND child.relname <> parent.relname`;
  const deletions = orderChildrenFirst(
    tables.map(({ tableName }) => tableName),
    foreignKeys,
  ).map((tableName) => prisma.$executeRawUnsafe(`DELETE FROM "public"."${tableName}"`));
  await prisma.$transaction(deletions);
}

// A row can only be deleted once no other row points to it, so tables that point to others go first.
function orderChildrenFirst(tableNames: string[], foreignKeys: ForeignKey[]): string[] {
  const ordered: string[] = [];
  const remaining = new Set(tableNames);
  while (remaining.size > 0) {
    const deletableNow = [...remaining].filter(
      (table) =>
        !foreignKeys.some(
          ({ childTable, parentTable }) => parentTable === table && remaining.has(childTable),
        ),
    );
    if (deletableNow.length === 0) throw new Error('Test setup error: the foreign keys form a cycle');
    deletableNow.forEach((table) => remaining.delete(table));
    ordered.push(...deletableNow);
  }
  return ordered;
}
