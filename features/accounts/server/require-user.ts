import { currentAccount, requireSameOrigin, AuthError } from './auth';

export async function requireUser(db: D1Database, request: Request) {
  const user = await currentAccount(db);
  if (!user) throw new AuthError('Hãy đăng nhập để tiếp tục.', 401);
  if (request.method !== 'GET') requireSameOrigin(request);
  return user;
}
