import { randomBytes, scryptSync } from 'node:crypto';
import { Database } from '@ghien-audio/database';
import { parseEnv } from '@ghien-audio/core';
const env = parseEnv();
if (!env.DATABASE_URL || !env.ADMIN_EMAIL || !env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 12)
  throw new Error(
    'Set DATABASE_URL, ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters) in .env',
  );
const salt = randomBytes(16).toString('hex');
const passwordHash = `${salt}:${scryptSync(env.ADMIN_PASSWORD, salt, 64).toString('hex')}`;
const database = new Database(env.DATABASE_URL);
try {
  await database.query('INSERT INTO users(email,password_hash,role) VALUES($1,$2,$3)', [
    env.ADMIN_EMAIL.toLowerCase(),
    passwordHash,
    'ADMIN',
  ]);
  console.log('Admin created. Remove ADMIN_PASSWORD from .env after provisioning.');
} finally {
  await database.close();
}
