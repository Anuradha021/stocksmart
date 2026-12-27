import { Role } from '@prisma/client';
import { env } from '../config/env';
import { disconnectDatabase, prisma } from '../config/database';
import { DEFAULT_CATEGORIES } from '../constants/categories';
import { DEFAULT_SETTINGS } from '../constants/settings';
import { BcryptPasswordHasher } from '../security/passwordHasher';

// A one-off setup script, not part of the running app, so it talks to Prisma directly
// instead of going through services. Every step is safe to run again: nothing is duplicated.

async function seedCategories(): Promise<void> {
  await prisma.category.createMany({ data: [...DEFAULT_CATEGORIES], skipDuplicates: true });
  console.log(`Categories ready: ${DEFAULT_CATEGORIES.map((category) => category.name).join(', ')}`);
}

async function seedSettings(): Promise<void> {
  await prisma.setting.createMany({
    data: Object.entries(DEFAULT_SETTINGS).map(([key, value]) => ({ key, value })),
    skipDuplicates: true,
  });
  console.log('Default settings ready');
}

// The first owner cannot be created through the API, because creating users
// already requires a logged-in owner.
async function seedFirstOwner(): Promise<void> {
  if (await prisma.user.findFirst({ where: { role: Role.OWNER } })) {
    console.log('An owner already exists, skipping owner creation');
    return;
  }

  const { SEED_OWNER_USERNAME, SEED_OWNER_PASSWORD, SEED_OWNER_NAME } = env;
  if (!SEED_OWNER_USERNAME || !SEED_OWNER_PASSWORD || !SEED_OWNER_NAME) {
    throw new Error('Set SEED_OWNER_USERNAME, SEED_OWNER_PASSWORD and SEED_OWNER_NAME in .env first');
  }

  await prisma.user.create({
    data: {
      name: SEED_OWNER_NAME,
      username: SEED_OWNER_USERNAME.toLowerCase(),
      passwordHash: await new BcryptPasswordHasher(env.BCRYPT_SALT_ROUNDS).hash(SEED_OWNER_PASSWORD),
      role: Role.OWNER,
      mustChangePassword: true,
    },
  });
  console.log(`Owner "${SEED_OWNER_USERNAME}" created. You must change the password at first login.`);
}

async function seed(): Promise<void> {
  await seedCategories();
  await seedSettings();
  await seedFirstOwner();
}

seed()
  .catch((error: unknown) => {
    console.error('Seeding failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(disconnectDatabase);
