import { beforeEach, describe, expect, it, vi } from 'vitest';
import { invalidatePublicResources, loadPublicResource, readPublicResource, seedPublicResource } from '../../shared/api/public-cache';
import { api } from '../../shared/api/client';

beforeEach(() => { vi.stubGlobal('window', {}); invalidatePublicResources(); });
describe('public browser resource reuse', () => {
  it('joins concurrent public requests, but never shares private account or library data', async () => {
    let finish!: (data: unknown) => void;
    const fetchPublic = vi.fn(() => new Promise(resolve => { finish = resolve; }));
    const one = loadPublicResource('/api/catalog', fetchPublic);
    const two = loadPublicResource('/api/catalog', fetchPublic);
    expect(fetchPublic).toHaveBeenCalledTimes(1);
    finish({ novels: [{ id: 'public' }] });
    expect(await one).toEqual(await two);
    const fetchPrivate = vi.fn(async () => ({ user: 'different-owner' }));
    await Promise.all([loadPublicResource('/api/auth/session', fetchPrivate), loadPublicResource('/api/auth/session', fetchPrivate)]);
    expect(fetchPrivate).toHaveBeenCalledTimes(2);
    seedPublicResource('/api/library', { favorites: ['private'] });
    expect(readPublicResource('/api/library')).toBeNull();
  });
  it('expires public data after ten seconds and allows fresh reads after invalidation', async () => {
    vi.useFakeTimers();
    seedPublicResource('/api/catalog', { novels: [1] });
    expect(readPublicResource('/api/catalog')).toEqual({ novels: [1] });
    vi.advanceTimersByTime(10001);
    expect(readPublicResource('/api/catalog')).toBeNull();
    const loader = vi.fn(async () => ({ novels: [2] }));
    expect(await loadPublicResource('/api/catalog', loader)).toEqual({ novels: [2] });
    invalidatePublicResources();
    expect(readPublicResource('/api/catalog')).toBeNull();
  });
  it('keeps a public request shared and cached when a private resource reloads', async () => {
    let finish!: (data: unknown) => void;
    const loader = vi.fn(() => new Promise(resolve => { finish = resolve; }));
    const first = loadPublicResource('/api/catalog', loader);
    invalidatePublicResources('/api/admin/dashboard');
    const second = loadPublicResource('/api/catalog', loader);
    expect(loader).toHaveBeenCalledTimes(1);
    const data = { novels: ['public'] };
    finish(data);
    expect(await Promise.all([first, second])).toEqual([data, data]);
    expect(readPublicResource('/api/catalog')).toEqual(data);
    expect(await loadPublicResource('/api/catalog', loader)).toEqual(data);
    expect(loader).toHaveBeenCalledTimes(1);
    invalidatePublicResources('/api/catalog');
    expect(readPublicResource('/api/catalog')).toBeNull();
  });
  it('does not restore an outdated response arriving after a successful mutation', async () => {
    let finish!: (value: unknown) => void;
    const pending = loadPublicResource('/api/catalog', () => new Promise(resolve => { finish = resolve; }));
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ok: true })));
    await api('/api/admin/novels', { action: 'hide' });
    finish({ novels: ['old'] });
    await pending;
    expect(readPublicResource('/api/catalog')).toBeNull();
  });
  it('never caches rejected requests or shares SSR cache across requests', async () => {
    await expect(loadPublicResource('/api/catalog', async () => { throw Error('unavailable'); })).rejects.toThrow('unavailable');
    expect(readPublicResource('/api/catalog')).toBeNull();
    vi.stubGlobal('window', undefined);
    seedPublicResource('/api/catalog', { novels: ['server'] });
    const loader = vi.fn(async () => ({ novels: [] }));
    await Promise.all([loadPublicResource('/api/catalog', loader), loadPublicResource('/api/catalog', loader)]);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
