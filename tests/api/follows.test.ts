import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GET, POST } from '../../app/api/[...path]/route';
import type { FollowSnapshot, FollowResult } from '../../features/library/types';
import { runtime, request } from '../support/runtime';
import { createDatabase, createBucket, seedNovel, seedUser, signIn, NOVEL, OTHER_NOVEL, USER_A, USER_B } from '../support/storage';

let store: ReturnType<typeof createDatabase>;
beforeEach(() => {
  store = createDatabase();
  Object.assign(runtime.env, { DB: store.db, BUCKET: createBucket().bucket });
  seedNovel(store.sql); seedNovel(store.sql, OTHER_NOVEL, 0);
  seedUser(store.sql); seedUser(store.sql, USER_B);
  signIn(store.sql);
});
afterEach(() => store.close());
const follow = (active = true, novelId = NOVEL) => POST(request('library', 'POST', { novelId, kind: 'follow', active }));
const snapshot = async () => await (await GET(request('library/follows'))).json() as FollowSnapshot;

describe('A-FOLLOWS: account followers on story cards', () => {
  it('counts each account once, ignores requested counters and supports idempotent removal', async () => {
    expect(await (await follow()).json()).toMatchObject({ ok: true, id: NOVEL, followers: 1, following: true });
    expect((await (await follow()).json() as FollowResult).followers).toBe(1);
    signIn(store.sql, USER_B);
    const response = await POST(request('library', 'POST', { novelId: NOVEL, kind: 'follow', active: true, followers: 999, listener: 'account:' + USER_A }));
    expect(await response.json()).toMatchObject({ followers: 2, following: true });
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    signIn(store.sql, USER_A);
    expect(await (await follow(false)).json()).toMatchObject({ followers: 1, following: false });
    expect((await (await follow(false)).json() as FollowResult).followers).toBe(1);
    expect((await snapshot()).novels).toEqual([{ id: NOVEL, followers: 1, following: false }]);
  });

  it('returns only public counts for guests without leaking account identities', async () => {
    await follow();
    store.sql.prepare("INSERT INTO collection_items(id,listener,novel_id,kind) VALUES('guest','anonymous',?,'follow'),('saved',?,?, 'favorite'),('orphan','account:removed',?,'follow')")
      .run(NOVEL, 'account:' + USER_B, NOVEL, NOVEL);
    runtime.cookies.clear();
    const response = await GET(request('library/follows'));
    const data = await response.json() as FollowSnapshot;
    expect(data).toEqual({ authenticated: false, novels: [{ id: NOVEL, followers: 1, following: false }] });
    expect(JSON.stringify(data)).not.toMatch(/account:|@|password|30000000/);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
  });

  it('requires sign-in for following, while leaving guest saved-library behavior available', async () => {
    runtime.cookies.clear();
    expect((await follow()).status).toBe(401);
    expect((await follow(false)).status).toBe(401);
    expect(store.sql.prepare("SELECT COUNT(*) n FROM collection_items WHERE kind='follow'").get()?.n).toBe(0);
    expect((await POST(request('library', 'POST', { novelId: NOVEL, kind: 'favorite', active: true }))).status).toBe(200);
  });

  it('hides unpublished stories, rejects cross-site writes and invalid requests', async () => {
    expect((await follow(true, OTHER_NOVEL)).status).toBe(404);
    expect((await follow(true, 'not-an-id')).status).toBe(400);
    expect((await POST(request('library', 'POST', { novelId: NOVEL, kind: 'follow', active: true }, { 'sec-fetch-site': 'cross-site' }))).status).toBe(403);
    expect((await snapshot()).novels).toEqual([{ id: NOVEL, followers: 0, following: false }]);
    await follow();
    store.sql.prepare('DELETE FROM users WHERE id=?').run(USER_A);
    runtime.cookies.clear();
    expect((await snapshot()).novels[0].followers).toBe(0);
  });
});
