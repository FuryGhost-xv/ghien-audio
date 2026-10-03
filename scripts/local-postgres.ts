import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
const password = process.env.LOCAL_DB_PASSWORD;
if (!password || password === 'change-this-local-password')
  throw new Error('Set a unique LOCAL_DB_PASSWORD and matching DATABASE_URL in .env');
const dir = resolve('.local/postgres');
const port = Number(process.env.LOCAL_DB_PORT || 5433);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid LOCAL_DB_PORT');
const postgres = new EmbeddedPostgres({
  databaseDir: dir,
  user: 'ghien_audio',
  password,
  port,
  persistent: true,
  authMethod: 'scram-sha-256',
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  postgresFlags: ['-h', '127.0.0.1'],
  onLog: (message) => console.log(String(message)),
  onError: (message) => console.error(String(message)),
});
if (!existsSync(resolve(dir, 'PG_VERSION'))) await postgres.initialise();
await postgres.start();
const client = postgres.getPgClient();
await client.connect();
if (!(await client.query("SELECT 1 FROM pg_database WHERE datname='ghien_audio'")).rowCount)
  await postgres.createDatabase('ghien_audio');
await client.end();
console.log(`Local PostgreSQL listening on 127.0.0.1:${port}. Keep this terminal open.`);
let stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  await postgres.stop();
  process.exit(0);
};
process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());
setInterval(() => {}, 60000);
