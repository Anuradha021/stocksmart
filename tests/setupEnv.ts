import path from 'path';
import dotenv from 'dotenv';

// Runs before any test file imports app code. Importing @prisma/client auto-loads .env
// (the dev database), and dotenv never overwrites a variable that is already set, so the
// test settings must be loaded first and with override.
process.env.NODE_ENV = 'test';
dotenv.config({ path: path.resolve(__dirname, '..', '.env.test'), override: true, quiet: true });
