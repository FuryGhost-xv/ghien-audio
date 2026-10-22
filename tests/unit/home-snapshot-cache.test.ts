import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cachedHomeSnapshot, invalidateHomeSnapshot } from '../../features/catalog/server/home-snapshot-cache';
import type { HomeData } from '../../features/catalog/types';

const data: HomeData = { catalog: { novels: [] }, all: { novels: [], page: 1, pages: 1, total: 0, offset: 0, pageSize: 45 }, rankings: { period: 'month', days: 30, items: [] } };
beforeEach(() => { vi.stubGlobal('caches', undefined); });
describe('public homepage edge data snapshot', () => {
  it('stores only successful public data for five seconds and purges after writes', async () => {
    let stored: Response | null = null;
    const cache = { match: vi.fn(async () => stored?.clone()), put: vi.fn(async (_key, response: Response) => { stored = response.clone(); }), delete: vi.fn(async () => { stored = null; return true; }) };
    vi.stubGlobal('caches', { default: cache });
    const source = vi.fn(async () => data);
    expect((await cachedHomeSnapshot(source)).cacheStatus).toBe('MISS');
    expect(cache.put.mock.calls[0][1].headers.get('cache-control')).toBe('public,max-age=5');
    expect((await cachedHomeSnapshot(source)).cacheStatus).toBe('HIT'); expect(source).toHaveBeenCalledTimes(1);
    await invalidateHomeSnapshot();
    expect((await cachedHomeSnapshot(source)).cacheStatus).toBe('MISS'); expect(source).toHaveBeenCalledTimes(2);
  });
  it('returns fresh data when cache is missing or fails and never caches loader failures', async () => {
    expect((await cachedHomeSnapshot(async () => data)).cacheStatus).toBe('BYPASS');
    const cache = { match: vi.fn(async () => { throw Error('cache unavailable'); }), put: vi.fn(async () => { throw Error('cache unavailable'); }) };
    vi.stubGlobal('caches', { default: cache });
    expect((await cachedHomeSnapshot(async () => data)).catalog).toEqual(data.catalog);
    cache.put.mockClear();
    await expect(cachedHomeSnapshot(async () => { throw Error('D1 unavailable'); })).rejects.toThrow('D1 unavailable');
    expect(cache.put).not.toHaveBeenCalled();
  });
  it('does not save a response calculated before a concurrent successful write', async () => {
    let resolve!: (value: HomeData) => void;
    const cache = { match: vi.fn(async () => undefined), put: vi.fn(), delete: vi.fn(async () => true) };
    vi.stubGlobal('caches', { default: cache });
    const request = cachedHomeSnapshot(() => new Promise<HomeData>(finish => { resolve = finish; }));
    await vi.waitFor(() => expect(cache.match).toHaveBeenCalled());
    await invalidateHomeSnapshot(); resolve(data); await request;
    expect(cache.put).not.toHaveBeenCalled();
  });
});
