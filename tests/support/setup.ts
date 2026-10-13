import { beforeEach, afterEach, vi } from 'vitest';
import { runtime } from './runtime';

vi.mock('next/headers', async () => {
  const { cookieJar } = await import('./runtime');
  return { cookies: async () => cookieJar };
});
vi.mock('next/server', async () => {
  const { runtime: state } = await import('./runtime');
  return { after: (work: () => Promise<void>) => state.deferred.push(work) };
});
beforeEach(() => {
  runtime.cookies.clear(); runtime.cookieOptions.clear(); runtime.deferred.length = 0;
  for (const key of Object.keys(runtime.env)) delete runtime.env[key];
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('Live network is forbidden in QA tests; inject a transport.'); }));
  class LocalFixedLengthStream extends TransformStream<Uint8Array, Uint8Array> { constructor(size: number) { super(); if (!Number.isSafeInteger(size) || size < 0) throw new Error('Invalid fixed stream size'); } }
  vi.stubGlobal('FixedLengthStream', LocalFixedLengthStream);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });
