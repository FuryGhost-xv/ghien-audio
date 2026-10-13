import { createHash } from 'node:crypto';

export const runtime = {
  env: {} as Record<string, unknown>,
  cookies: new Map<string, string>(),
  cookieOptions: new Map<string, Record<string, unknown>>(),
  deferred: [] as Array<() => Promise<void>>,
};
export const cookieJar = {
  get(name: string) { const value = runtime.cookies.get(name); return value === undefined ? undefined : { name, value }; },
  set(name: string, value: string, options: Record<string, unknown> = {}) {
    runtime.cookies.set(name, value); runtime.cookieOptions.set(name, options);
  },
};
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const ORIGIN = 'http://127.0.0.1:4173';
export function request(path: string, method = 'GET', data?: unknown, extra: Record<string, string> = {}) {
  return new Request(ORIGIN + '/api/' + path, { method, headers: { origin: ORIGIN, 'cf-connecting-ip': '192.0.2.1', ...extra }, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
}
