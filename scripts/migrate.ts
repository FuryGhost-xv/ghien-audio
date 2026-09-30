import { Database } from '@ghien-audio/database';
import { migrate } from '@ghien-audio/database/migrate';
import { parseEnv } from '@ghien-audio/core';
const env = parseEnv();
if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const database = new Database(env.DATABASE_URL);
try {
  await migrate(database.pool);
  console.log('Database migrations applied.');
} finally {
  await database.close();
}
