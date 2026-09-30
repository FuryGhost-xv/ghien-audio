import { cookies } from 'next/headers';
import { createHash, createHmac, randomBytes, timingSafeEqual, scryptSync } from 'node:crypto';
import { DomainError, parseEnv, type User } from '@ghien-audio/core';
import { db } from './db';
const SESSION = 'ghien_session',
  LISTENER = 'ghien_listener';
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const actual = scryptSync(password, salt, 64),
    expected = Buffer.from(hash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION)?.value;
  if (!token) return null;
  return db().getSession(digest(token));
}
export async function requireStaff(adminOnly = false): Promise<User> {
  const user = await currentUser();
  if (!user || user.disabled)
    throw new DomainError('UNAUTHORIZED', 'Vui lòng đăng nhập khu vực sản xuất.', 401);
  if (!['ADMIN', 'EDITOR'].includes(user.role) || (adminOnly && user.role !== 'ADMIN'))
    throw new DomainError('FORBIDDEN', 'Tài khoản không có quyền thực hiện thao tác này.', 403);
  return user;
}
export async function createLogin(userId: string) {
  const token = randomBytes(32).toString('base64url');
  await db().createSession(digest(token), userId, new Date(Date.now() + 7 * 86400000));
  (await cookies()).set(SESSION, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 86400,
  });
}
export async function logout() {
  const jar = await cookies();
  const token = jar.get(SESSION)?.value;
  if (token) await db().deleteSession(digest(token));
  jar.delete(SESSION);
}
export async function listenerId(): Promise<string> {
  const jar = await cookies(),
    secret = parseEnv().SESSION_SECRET;
  if (!secret || secret.length < 32)
    throw new DomainError('SETUP_REQUIRED', 'Cần cấu hình SESSION_SECRET tối thiểu 32 ký tự.', 503);
  const existing = jar.get(LISTENER)?.value;
  const [id, signature] = (existing || '').split('.');
  const sign = (value: string) => createHmac('sha256', secret).update(value).digest('base64url');
  if (id && /^[a-f0-9]{48}$/.test(id) && signature) {
    const expected = Buffer.from(sign(id)),
      actual = Buffer.from(signature);
    if (expected.length === actual.length && timingSafeEqual(expected, actual)) return `anon:${id}`;
  }
  const fresh = randomBytes(24).toString('hex');
  jar.set(LISTENER, `${fresh}.${sign(fresh)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 365 * 86400,
  });
  return `anon:${fresh}`;
}
export async function rateLimit(key: string, max: number, seconds: number) {
  const result = await db().query<{ count: number }>(
    `INSERT INTO rate_limits(key,count,expires_at) VALUES($1,1,now()+($2::int*interval '1 second')) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN rate_limits.expires_at<now() THEN 1 ELSE rate_limits.count+1 END,expires_at=CASE WHEN rate_limits.expires_at<now() THEN now()+($2::int*interval '1 second') ELSE rate_limits.expires_at END RETURNING count`,
    [key, seconds],
  );
  if (result.rows[0]!.count > max)
    throw new DomainError('RATE_LIMIT', 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.', 429);
}
