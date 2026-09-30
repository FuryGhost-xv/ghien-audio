import { parseEnv } from '@ghien-audio/core';
import { Database } from './index';
import { migrate } from './migrate';
const env = parseEnv();
if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required to run database migrations.');
const database = new Database(env.DATABASE_URL);
try {
  console.log(
    JSON.stringify({ event: 'migrations.completed', applied: await migrate(database.pool) }),
  );
} finally {
  await database.close();
}
