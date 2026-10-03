import { Database } from '@ghien-audio/database';
import { DomainError, parseEnv } from '@ghien-audio/core';
const globalDb = globalThis as unknown as { ghienDb?: Database };
export function db(): Database {
  const env = parseEnv();
  if (!env.DATABASE_URL)
    throw new DomainError(
      'SETUP_REQUIRED',
      'Chưa kết nối cơ sở dữ liệu. Hãy cấu hình DATABASE_URL và chạy migration theo README.',
      503,
    );
  return (globalDb.ghienDb ??= new Database(env.DATABASE_URL));
}
