import { createApp } from './app';
import { env } from './backend/config/env';
import { isDatabaseReachable, disconnectDatabase } from './backend/config/database';

async function start(): Promise<void> {
  if (!(await isDatabaseReachable())) {
    console.error(
      'Could not connect to the database. Check DATABASE_URL in .env and that PostgreSQL is running.',
    );
    process.exit(1);
  }

  const server = createApp().listen(env.PORT, () => {
    console.log(`StockSmart API running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  // Finish in-flight requests before closing the database, so a sale being saved
  // during Ctrl+C is not cut off halfway.
  const shutdown = (signal: string) => {
    console.log(`${signal} received, shutting down...`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
