import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authAction, currentAccount, listenerIdentity, requireSameOrigin } from '../../features/accounts/server/auth';
import { readCollections, writeCollection } from '../../features/library/server/collections';
import { hashPassword } from '../../features/accounts/server/password-crypto';
import { runtime, request, ORIGIN, digest } from '../support/runtime';
import { createDatabase, seedNovel, seedChapter, seedUser, signIn, NOVEL, OTHER_NOVEL, CHAPTER, USER_A, USER_B } from '../support/storage';

let store: ReturnType<typeof createDatabase>;
beforeEach(() => { store=createDatabase(); seedNovel(store.sql); seedNovel(store.sql,OTHER_NOVEL,0); seedChapter(store.sql); });
afterEach(() => store.close());
describe('I-AUTH: SQLite transactions and real account logic', () => {
  it.each<Record<string,string>>([{}, {origin:'https://evil.invalid'}, {origin:ORIGIN,'sec-fetch-site':'cross-site'}])('requires same-origin mutation %j', headers => {
    expect(() => requireSameOrigin(new Request(ORIGIN+'/api/auth/login',{method:'POST',headers}))).toThrow();
  });
  it('registers normalized email/name, stores hashed sessions and logs out', async () => {
    const result=await authAction(store.db,request('auth/register','POST'),'auth/register',{email:'  TEST@EXAMPLE.INVALID ',name:'  Ha\u0300 An  ',password:'QA-password-2026',remember:true});
    expect(result.user?.email).toBe('test@example.invalid'); expect(result.user?.name).toBe('Hà An');
    const token=runtime.cookies.get('ghien_session')!;
    const session=store.sql.prepare("SELECT key AS token_hash FROM auth_state WHERE kind='SESSION'").get()!;
    expect(session.token_hash).toBe(digest(token)); expect(session.token_hash).not.toBe(token);
    expect(runtime.cookieOptions.get('ghien_session')).toMatchObject({httpOnly:true,sameSite:'lax',path:'/',maxAge:30*86400});
    expect((await currentAccount(store.db))?.id).toBe(result.user?.id);
    expect(await listenerIdentity(store.db)).toBe('account:'+result.user?.id);
    await expect(authAction(store.db,request('auth/register','POST'),'auth/register',{email:'test@example.invalid',name:'Người nghe',password:'QA-password-2026'})).rejects.toMatchObject({status:409});
    await authAction(store.db,request('auth/logout','POST'),'auth/logout');
    expect(await currentAccount(store.db)).toBeNull(); expect(store.sql.prepare("SELECT COUNT(*) n FROM auth_state WHERE kind='SESSION'").get()?.n).toBe(0);
    expect(runtime.cookieOptions.get('ghien_session')?.maxAge).toBe(0);
  });
  it('rejects invalid names, short passwords and unsupported methods', async () => {
    await expect(authAction(store.db,request('auth/register','POST'),'auth/register',{email:'a@example.invalid',name:'a',password:'QA-password-2026'})).rejects.toMatchObject({status:400});
    await expect(authAction(store.db,request('auth/register','POST'),'auth/register',{email:'a@example.invalid',name:'An',password:'short'})).rejects.toMatchObject({status:400});
    await expect(authAction(store.db,request('auth/login'),'auth/login')).rejects.toMatchObject({status:405});
    await expect(authAction(store.db,request('auth/session','POST'),'auth/session')).rejects.toMatchObject({status:405});
    await expect(authAction(store.db,request('auth/no-such','POST'),'auth/no-such')).rejects.toMatchObject({status:404});
  });
  it('returns a uniform error for unknown account and incorrect password, and rate limits', async () => {
    seedUser(store.sql,USER_A,'LISTENER',await hashPassword('QA-password-2026'));
    for(const email of ['a@example.invalid','unknown@example.invalid']) await expect(authAction(store.db,request('auth/login','POST'),'auth/login',{email,password:'wrong'})).rejects.toMatchObject({status:401,message:'Email hoặc mật khẩu không đúng.'});
    for(let i=0;i<9;i++) await expect(authAction(store.db,request('auth/login','POST'),'auth/login',{email:'a@example.invalid',password:'wrong'})).rejects.toMatchObject({status:401});
    await expect(authAction(store.db,request('auth/login','POST'),'auth/login',{email:'a@example.invalid',password:'wrong'})).rejects.toMatchObject({status:429});
  });
  it('rotates session on login and imports only guest completions/library/collections', async () => {
    seedUser(store.sql,USER_A,'LISTENER',await hashPassword('QA-password-2026')); seedUser(store.sql,USER_B);
    const previous=signIn(store.sql),guest='e'.repeat(64); runtime.cookies.set('ghien_listener',guest);
    store.sql.prepare("INSERT INTO listening_completions(listener,chapter_id,completed_at) VALUES(?,?,?)").run(guest,CHAPTER,'2026-02-01T00:00:00.000Z');
    store.sql.prepare("INSERT INTO listening_completions(listener,chapter_id,completed_at) VALUES(?,?,?)").run('account:'+USER_A,CHAPTER,'2026-03-01T00:00:00.000Z');
    store.sql.prepare("INSERT INTO collection_items(id,listener,novel_id,kind) VALUES(lower(hex(randomblob(16))),?,?,?)").run(guest,NOVEL,'follow');
    const list=await writeCollection(store.db,guest,{action:'create',name:'Nghe sau',novelId:NOVEL});
    await authAction(store.db,request('auth/login','POST'),'auth/login',{email:'a@example.invalid',password:'QA-password-2026',importGuest:true});
    expect(runtime.cookies.get('ghien_session')).not.toBe(previous); expect(runtime.cookies.get('ghien_listener')).not.toBe(guest);
    expect(store.sql.prepare("SELECT key AS token_hash FROM auth_state WHERE kind='SESSION' AND key=?").get(digest(previous))).toBeUndefined();
    expect(store.sql.prepare("SELECT completed_at FROM listening_completions WHERE listener=?").get('account:'+USER_A)?.completed_at).toBe('2026-03-01T00:00:00.000Z');
    expect((await readCollections(store.db,'account:'+USER_A)).collections[0].novels).toHaveLength(1);
    expect((await readCollections(store.db,'account:'+USER_B)).collections).toEqual([]);
    expect((await readCollections(store.db,guest)).collections[0].id).toBe(list.id);
  });
  it('rejects expired sessions and preserves a valid guest identity', async () => {
    seedUser(store.sql); const token=signIn(store.sql);
    store.sql.prepare("UPDATE auth_state SET expires_at=? WHERE kind='SESSION'").run(new Date(0).toISOString());
    expect(await currentAccount(store.db)).toBeNull();
    runtime.cookies.set('ghien_listener','f'.repeat(64)); expect(await listenerIdentity(store.db)).toBe('f'.repeat(64));
    runtime.cookies.set('ghien_listener','malformed'); expect(await listenerIdentity(store.db)).toMatch(/^[a-f0-9]{64}$/);
    runtime.cookies.set('ghien_session',token.slice(1)); expect(await currentAccount(store.db)).toBeNull();
  });
});
describe('I-LIST: ownership, normalization and atomic memberships', () => {
  it('replaces 200 items with four statements, then reads lists in one database call', async () => {
    const ids = [NOVEL, ...Array.from({ length: 199 }, () => crypto.randomUUID())];
    for (const id of ids.slice(1)) seedNovel(store.sql, id);
    const list = await writeCollection(store.db, 'account:a', { action: 'create', name: '200 truyện' });
    if (!list.id) throw new Error('Expected created list');
    const prepare = vi.spyOn(store.db, 'prepare');
    const batch = vi.spyOn(store.db, 'batch');

    await writeCollection(store.db, 'account:a', { action: 'items', id: list.id, novelIds: ids });

    expect(prepare).toHaveBeenCalledTimes(4);
    expect(batch).toHaveBeenCalledTimes(1);
    expect(batch.mock.calls[0][0]).toHaveLength(2);
    const saved = store.sql.prepare('SELECT id,novel_id FROM collection_items WHERE collection_id=?').all(list.id);
    expect(new Set(saved.map(row => row.novel_id))).toEqual(new Set(ids));
    expect(saved.every(row => /^[a-f0-9-]{36}$/.test(String(row.id)))).toBe(true);

    prepare.mockClear(); batch.mockClear();
    const read = await readCollections(store.db, 'account:a');
    expect(read.collections[0].novels).toHaveLength(200);
    expect(prepare).toHaveBeenCalledTimes(2);
    expect(batch).toHaveBeenCalledTimes(1);
    expect((await readCollections(store.db, 'account:b')).collections).toEqual([]);
    await writeCollection(store.db, 'account:a', { action: 'items', id: list.id, novelIds: [] });
    expect((await readCollections(store.db, 'account:a')).collections[0].novels).toEqual([]);
  });
  it('rolls back replacement if inserting a new membership fails', async () => {
    store.sql.prepare('UPDATE novels SET status=1 WHERE id=?').run(OTHER_NOVEL);
    const list = await writeCollection(store.db, 'account:a', { action: 'create', name: 'Giữ nội dung', novelId: NOVEL });
    store.sql.exec(`CREATE TRIGGER reject_membership BEFORE INSERT ON collection_items
      WHEN NEW.novel_id='${OTHER_NOVEL}' BEGIN SELECT RAISE(ABORT, 'forced failure'); END`);

    await expect(writeCollection(store.db, 'account:a', {
      action: 'items', id: list.id, novelIds: [OTHER_NOVEL],
    })).rejects.toThrow('forced failure');

    expect((await readCollections(store.db, 'account:a')).collections[0].novels.map(novel => novel.id)).toEqual([NOVEL]);
  });
  it('normalizes whitespace/NFC and rejects duplicates within one owner', async () => {
    const first=await writeCollection(store.db,'account:a',{action:'create',name:'  Nghe   Ha\u0300  ',novelId:NOVEL});
    expect((await readCollections(store.db,'account:a')).collections[0]).toMatchObject({id:first.id,name:'Nghe Hà'});
    await expect(writeCollection(store.db,'account:a',{action:'create',name:'nghe hà'})).rejects.toMatchObject({status:409});
    await writeCollection(store.db,'account:b',{action:'create',name:'Nghe Hà'});
    await writeCollection(store.db,'account:a',{action:'rename',id:first.id,name:'Đổi tên'});
    expect((await readCollections(store.db,'account:a')).collections[0].name).toBe('Đổi tên');
  });
  it.each(['rename','delete','membership','items'])('denies another owner %s', async action => {
    const first=await writeCollection(store.db,'account:a',{action:'create',name:'Riêng tư',novelId:NOVEL});
    await expect(writeCollection(store.db,'account:b',{action,id:first.id,name:'X',novelId:NOVEL,active:false,novelIds:[]})).rejects.toMatchObject({status:404});
    expect((await readCollections(store.db,'account:a')).collections[0].novels).toHaveLength(1);
  });
  it('deduplicates replacement and does not destroy contents when a novel is hidden', async () => {
    const first=await writeCollection(store.db,'account:a',{action:'create',name:'Danh sách',novelId:NOVEL});
    await writeCollection(store.db,'account:a',{action:'items',id:first.id,novelIds:[NOVEL,NOVEL]});
    expect((await readCollections(store.db,'account:a')).collections[0].novels).toHaveLength(1);
    await expect(writeCollection(store.db,'account:a',{action:'items',id:first.id,novelIds:[OTHER_NOVEL]})).rejects.toMatchObject({status:404});
    expect((await readCollections(store.db,'account:a')).collections[0].novels).toHaveLength(1);
    await writeCollection(store.db,'account:a',{action:'membership',id:first.id,novelId:NOVEL,active:true});
    await writeCollection(store.db,'account:a',{action:'membership',id:first.id,novelId:NOVEL,active:false});
    expect((await readCollections(store.db,'account:a')).collections[0].novels).toHaveLength(0);
    await writeCollection(store.db,'account:a',{action:'delete',id:first.id}); expect((await readCollections(store.db,'account:a')).collections).toEqual([]);
  });
  it('enforces 50 lists and input bounds', async () => {
    for(let i=0;i<50;i++) await writeCollection(store.db,'account:a',{action:'create',name:'Danh sách '+i});
    await expect(writeCollection(store.db,'account:a',{action:'create',name:'Quá giới hạn'})).rejects.toThrow('50');
    await expect(writeCollection(store.db,'account:a',{action:'create',name:' '})).rejects.toMatchObject({status:400});
    await expect(writeCollection(store.db,'account:a',{action:'create',name:'x'.repeat(71)})).rejects.toMatchObject({status:400});
    await expect(writeCollection(store.db,'account:a',{action:'create',name:'Truyện ẩn',novelId:OTHER_NOVEL})).rejects.toMatchObject({status:404});
  });
});
