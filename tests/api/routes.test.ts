import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as routes from '../../app/api/[...path]/route';
import type { Novel, Chapter } from '../../features/novels/types';
import type { Progress } from '../../features/listening/types';
import { runtime, request, ORIGIN } from '../support/runtime';
import { createDatabase, createBucket, seedNovel, seedChapter, seedUser, signIn, novelData, NOVEL, OTHER_NOVEL, CHAPTER, DRAFT, USER_A, USER_B, AUDIO_KEY, DRAFT_KEY } from '../support/storage';
let store:ReturnType<typeof createDatabase>,storage:ReturnType<typeof createBucket>;
type CheckedBody = { novels: Novel[]; chapters: Chapter[]; items: { positionSeconds: number; listeners: number; listens: number }[]; favorites: Novel[]; collections: { id: string }[]; id: string; page: number; pages: number; total: number; days: number; preservedCloudChapters: number };
type CheckedResponse = Omit<Response, 'json'> & { json(): Promise<CheckedBody> };
// Test assertions validate the endpoint-specific fields; this annotation only
// narrows Cloudflare's unknown JSON return type for TypeScript consumers.
const typed = (handler: (request: Request) => Promise<Response>) => async (request: Request) => await handler(request) as CheckedResponse;
const GET=typed(routes.GET), POST=typed(routes.POST), PUT=typed(routes.PUT), HEAD=typed(routes.HEAD), DELETE=typed(routes.DELETE);
beforeEach(async()=>{
  store=createDatabase();storage=createBucket();Object.assign(runtime.env,{DB:store.db,BUCKET:storage.bucket,PUBLISH_TOKEN:'qa-local-publisher'});
  seedNovel(store.sql);seedNovel(store.sql,OTHER_NOVEL,0);seedChapter(store.sql);seedChapter(store.sql,DRAFT,NOVEL,'DRAFT',DRAFT_KEY,2);
  seedUser(store.sql);seedUser(store.sql,USER_B);signIn(store.sql);
  await storage.bucket.put(AUDIO_KEY,new Uint8Array([1,2,3,4,5,6,7,8]));await storage.bucket.put(DRAFT_KEY,new Uint8Array([9,9,9,9]));
});
afterEach(()=>store.close());
const publisher=(path:string,method='GET',data?:unknown)=>request(path,method,data,{authorization:'Bearer qa-local-publisher'});
describe('A-CATALOG: real route with SQLite/R2 adapters',()=>{
  it('searches Vietnamese without accent/case/đ and never includes hidden novels',async()=>{
    const response=await GET(request('catalog?q=DUONG'));expect(response.status).toBe(200);const data=await response.json();expect(data.novels.map((novel:{id:string})=>novel.id)).toEqual([NOVEL]);
    expect(JSON.stringify(data)).not.toContain('password_hash');expect(response.headers.get('cache-control')).toBe('no-store');
    expect((await(await GET(request('catalog?q=no-such-story'))).json()).novels).toEqual([]);
  });
  it('paginates all catalog at 45 with deterministic boundaries',async()=>{
    for(let i=3;i<49;i++)seedNovel(store.sql,`10000000-0000-4000-8000-${String(i).padStart(12,'0')}`);
    const first = await (await GET(request('catalog/all?page=1'))).json();
    expect(first.total).toBe(47);
    expect(first.novels).toHaveLength(45);
    expect(first.novels[0].id).toBe(NOVEL);
    expect(first.pages).toBe(2);
    const last = await (await GET(request('catalog/all?page=999'))).json();
    expect(last.page).toBe(2);
    expect(last.novels).toHaveLength(2);
    expect(new Set([...first.novels, ...last.novels].map(novel => novel.id)).size).toBe(47);
    expect((await(await GET(request('catalog/all?page=NaN'))).json()).page).toBe(1);
  });
  it('returns only published chapters with audio; hidden/missing/invalid identifiers fail',async()=>{
    const detail=await(await GET(request('novels/'+NOVEL))).json();expect(detail.chapters.map((chapter:{id:string})=>chapter.id)).toEqual([CHAPTER]);expect(detail.chapters[0].audioUrl).toBe('/api/media/'+AUDIO_KEY);
    expect((await GET(request('novels/'+OTHER_NOVEL))).status).toBe(404);expect((await GET(request('novels/not-uuid'))).status).toBe(400);
  });
  it('serves range and HEAD for published media; denies draft/hidden/orphan audio',async()=>{
    const range=await GET(request('media/'+AUDIO_KEY,'GET',undefined,{range:'bytes=1-3'}));expect(range.status).toBe(206);expect(range.headers.get('content-range')).toBe('bytes 1-3/8');expect(new Uint8Array(await range.arrayBuffer())).toEqual(new Uint8Array([2,3,4]));
    const head=await HEAD(request('media/'+AUDIO_KEY,'HEAD'));expect(head.status).toBe(200);expect(head.headers.get('content-length')).toBe('8');expect(await head.text()).toBe('');
    expect((await GET(request('media/'+DRAFT_KEY))).status).toBe(404);expect((await GET(request('media/orphan'))).status).toBe(404);
    store.sql.prepare("UPDATE novels SET status=0 WHERE id=?").run(NOVEL);expect((await GET(request('media/'+AUDIO_KEY))).status).toBe(404);
  });
  it('serves cover only when visible novel references that key',async()=>{
    const cover=`covers/${NOVEL}/${'c'.repeat(64)}.webp`;await storage.bucket.put(cover,new Uint8Array([1,2]));
    expect((await GET(request('media/'+cover))).status).toBe(404);
    store.sql.prepare("UPDATE novels SET data=json_set(data,'$.coverUrl',?) WHERE id=?").run('/api/media/'+cover,NOVEL);
    expect((await GET(request('media/'+cover))).status).toBe(200);expect(await(await HEAD(request('media/'+cover,'HEAD'))).text()).toBe('');
  });
});
describe('A-PRIVATE: CSRF, account isolation, progress and library',()=>{
  it('rejects writes to the legacy progress endpoint and validates completions',async()=>{
    expect((await POST(request('progress','POST',{chapterId:CHAPTER,novelId:NOVEL,positionSeconds:30}))).status).toBe(410);
    expect((await(await GET(request('progress'))).json()).items).toEqual([]);
    expect((await POST(request('listening/completed','POST',{chapterId:CHAPTER,novelId:NOVEL}))).status).toBe(200);
    expect((await POST(request('listening/completed','POST',{chapterId:CHAPTER,novelId:NOVEL}))).status).toBe(200);
    expect(store.sql.prepare('SELECT COUNT(*) n FROM listening_completions').get()?.n).toBe(1);
    expect((await POST(request('listening/completed','POST',{chapterId:DRAFT,novelId:NOVEL}))).status).toBe(404);
    expect((await POST(request('listening/completed','POST',{chapterId:CHAPTER,novelId:OTHER_NOVEL}))).status).toBe(404);
    expect((await POST(request('listening/completed','POST',{chapterId:CHAPTER,novelId:NOVEL,positionSeconds:30}))).status).toBe(400);
    expect((await POST(request('listening/completed','POST',{chapterId:CHAPTER,novelId:NOVEL},{origin:'https://evil.invalid'}))).status).toBe(403);
    signIn(store.sql,USER_B);const response=await GET(request('progress'));expect((await response.json()).items).toEqual([]);expect(response.headers.get('cache-control')).toBe('private, no-store');
  });
  it('shares account progress across sessions and keeps one completion for a resumed playback', async () => {
    const runId = crypto.randomUUID();
    const entry = {
      chapterId: CHAPTER, audioKey: AUDIO_KEY, positionSeconds: 89, durationSeconds: 120,
      updatedAt: new Date().toISOString(), allowCreate: true,
      listeningRun: { id: runId, seconds: 89, playedThrough: 89, sent: false },
    };
    const change = (data: unknown) => POST(request('listening/progress', 'POST', data));
    const read = () => routes.GET(request('listening/progress'));
    expect((await change({ accountId: USER_B, action: 'save', entries: [entry] })).status).toBe(403);
    expect((await change({ accountId: USER_A, action: 'save', entries: [entry] })).status).toBe(200);
    expect((await change({ accountId: USER_A, action: 'save', entries: [
      { ...entry, positionSeconds: 20, updatedAt: '2026-01-01T00:00:00.000Z' },
    ] })).status).toBe(200);
    runtime.cookies.delete('ghien_session');
    expect((await read()).status).toBe(401);
    signIn(store.sql, USER_B);
    expect(await (await read()).json()).toEqual({ accountId: USER_B, items: [] });
    signIn(store.sql, USER_A);
    const response = await read();
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    const initial = await response.json() as { items: Progress[] };
    expect(initial.items[0]).toMatchObject({ positionSeconds: 89, listeningRun: entry.listeningRun });
    expect(store.sql.prepare('SELECT COUNT(*) n FROM listening_completions').get()?.n).toBe(0);

    const record = () => POST(request('listening/completed', 'POST', {
      novelId: NOVEL, chapterId: CHAPTER, playbackId: runId,
    }));
    expect((await Promise.all([record(), record()])).every(result => result.ok)).toBe(true);
    const data = await (await read()).json() as { items: Progress[] };
    expect(data.items[0].listeningRun).toMatchObject({ id: runId, sent: true });
    expect((await change({ accountId: USER_A, action: 'remove', chapterId: CHAPTER })).status).toBe(200);
    expect((await change({ accountId: USER_A, action: 'save', entries: [
      { ...entry, updatedAt: new Date().toISOString(), allowCreate: false },
    ] })).status).toBe(200);
    const removed = await (await read()).json() as { items: Progress[] };
    expect(removed.items).toEqual([]);
    expect(store.sql.prepare('SELECT COUNT(*) n FROM listening_completions').get()?.n).toBe(1);
  });
  it('keeps the 20 latest playable chapters per account with bounded writes', async () => {
    const entries = Array.from({ length: 21 }, (_, index) => {
      const chapterId = crypto.randomUUID();
      const audioKey = `${NOVEL}/${chapterId}/${'a'.repeat(64)}.mp3`;
      seedChapter(store.sql, chapterId, NOVEL, 'PUBLISHED', audioKey, index + 3);
      return {
        chapterId, audioKey, positionSeconds: 10, durationSeconds: 120, allowCreate: true,
        updatedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString(),
      };
    });
    const save = (values: typeof entries) => POST(request('listening/progress', 'POST', { accountId: USER_A, action: 'save', entries: values }));
    expect((await save(entries)).status).toBe(400);
    expect((await save(entries.slice(0, 20))).ok).toBe(true);
    expect((await save([entries[20], { ...entries[0], chapterId: DRAFT, audioKey: DRAFT_KEY }])).ok).toBe(true);
    const { items } = await (await routes.GET(request('listening/progress'))).json() as { items: Progress[] };
    expect(items.map(item => item.chapter.id)).toEqual(entries.slice(1).reverse().map(item => item.chapterId));
    expect(store.sql.prepare('SELECT COUNT(*) n FROM listening_progress').get()?.n).toBe(20);
  });
  it('adds each qualifying chapter and replay, with one row per playback even on concurrent retries', async () => {
    const chapters = [CHAPTER, ...Array.from({ length: 9 }, (_, index) => {
      const id = crypto.randomUUID();
      seedChapter(store.sql, id, NOVEL, 'PUBLISHED', AUDIO_KEY, index + 3);
      return id;
    })];
    const firstPlayback = crypto.randomUUID();
    const record = (chapterId: string, playbackId: string, completedAt?: string) =>
      POST(request('listening/completed', 'POST', { novelId: NOVEL, chapterId, playbackId, completedAt }));
    const total = () => store.sql.prepare("SELECT json_extract(data,'$.listeningCount') AS count FROM novels WHERE id=?").get(NOVEL)?.count;

    const originalTime = new Date(Date.now() - 2 * 86400000).toISOString();
    const results = await Promise.all(chapters.map((chapterId, index) =>
      record(chapterId, index ? crypto.randomUUID() : firstPlayback, index ? undefined : originalTime)));
    expect(results.every(response => response.ok)).toBe(true);
    expect(total()).toBe(10);

    await Promise.all([record(CHAPTER, firstPlayback), record(CHAPTER, firstPlayback)]);
    expect(total()).toBe(10);
    expect(store.sql.prepare('SELECT completed_at FROM listening_completions WHERE playback_id=?').get(firstPlayback)?.completed_at).toBe(originalTime);
    expect((await record(CHAPTER, crypto.randomUUID())).ok).toBe(true);
    expect(total()).toBe(11);

    signIn(store.sql, USER_B);
    expect((await record(CHAPTER, firstPlayback)).ok).toBe(true);
    expect(total()).toBe(11);
    expect((await record(CHAPTER, crypto.randomUUID())).ok).toBe(true);
    expect(total()).toBe(12);
  });
  it('rejects forged actor and cross-origin writes; does not alter existing records',async()=>{
    const data={novelId:NOVEL,kind:'favorite',active:true,listener:'account:'+USER_B};
    expect((await POST(request('library','POST',data,{origin:'https://evil.invalid'}))).status).toBe(403);
    expect((await POST(request('library','POST',data,{'sec-fetch-site':'cross-site'}))).status).toBe(403);
    expect((await POST(request('library','POST',data))).status).toBe(200);
    expect(store.sql.prepare("SELECT listener FROM collection_items").get()?.listener).toBe('account:'+USER_A);
    expect((await POST(request('library','POST',data))).status).toBe(200);expect(store.sql.prepare("SELECT COUNT(*) n FROM collection_items").get()?.n).toBe(1);
    signIn(store.sql,USER_B);expect((await(await GET(request('library'))).json()).favorites).toEqual([]);
    expect((await POST(request('library','POST',{novelId:OTHER_NOVEL,active:true}))).status).toBe(404);
  });
  it('routes collections to owner and protects another account at route boundary',async()=>{
    const created=await(await POST(request('collections','POST',{action:'create',name:'API riêng',novelId:NOVEL}))).json();
    signIn(store.sql,USER_B);expect((await POST(request('collections','POST',{action:'delete',id:created.id}))).status).toBe(404);
    expect((await(await GET(request('collections'))).json()).collections).toEqual([]);
  });
  it('returns uniform forgot responses and only queues background delivery without network',async()=>{
    Object.assign(runtime.env,{PUBLIC_SITE_URL:'https://example.invalid',SMTP2GO_API_KEY:'api-'+ 'x'.repeat(32),MAIL_FROM:'sender@example.invalid'});
    const one=await(await POST(request('auth/forgot-password','POST',{email:'a@example.invalid'}))).json();
    const two=await(await POST(request('auth/forgot-password','POST',{email:'unknown@example.invalid'}))).json();
    expect(one).toEqual(two);expect(runtime.deferred).toHaveLength(2);expect(fetch).not.toHaveBeenCalled();
  });
});
describe('A-PUBLISHER: token boundary and sync consistency',()=>{
  it('requires correct publisher token independent of signed-in listener',async()=>{
    expect((await GET(request('sync/home'))).status).toBe(401);expect((await GET(request('sync/home','GET',undefined,{authorization:'Bearer wrong'}))).status).toBe(401);
    expect((await GET(publisher('sync/home'))).status).toBe(200);
  });
  it('checks object presence, chapter ownership and duplicate numbers',async()=>{
    const chapter={id:CHAPTER,novelId:NOVEL,number:1,title:'One',status:'PUBLISHED',durationSeconds:120,publishedAt:null,audioKey:AUDIO_KEY};
    expect((await POST(publisher('sync','POST',{novel:novelData(),chapters:[{...chapter,audioKey:AUDIO_KEY.replace('a'.repeat(64),'f'.repeat(64))}]}))).status).toBe(400);
    expect((await POST(publisher('sync','POST',{novel:novelData(),chapters:[{...chapter,novelId:OTHER_NOVEL}]}))).status).toBe(400);
    expect((await POST(publisher('sync','POST',{novel:novelData(),chapters:[chapter,chapter]}))).status).toBe(409);
    expect((await POST(publisher('sync','POST',{novel:novelData(),chapters:[chapter]}))).status).toBe(200);
  });
  it('preserves cloud chapters/admin overrides and refuses destructive cloud deletion',async()=>{
    store.sql.prepare("UPDATE chapters SET managed_by='cloud' WHERE id=?").run(DRAFT);
    store.sql.prepare("UPDATE novels SET admin_overrides=? WHERE id=?").run(JSON.stringify({title:'Admin giữ tên'}),NOVEL);
    const chapter={id:CHAPTER,novelId:NOVEL,number:1,title:'One',status:'PUBLISHED',durationSeconds:120,publishedAt:null,audioKey:AUDIO_KEY};
    const synced=await POST(publisher('sync','POST',{novel:novelData(),chapters:[chapter]}));expect(synced.status).toBe(200);expect((await synced.json()).preservedCloudChapters).toBe(1);
    expect(store.sql.prepare("SELECT json_extract(data,'$.title') AS title FROM novels WHERE id=?").get(NOVEL)?.title).toBe('Admin giữ tên');
    expect((await DELETE(publisher('sync/novels/'+NOVEL,'DELETE'))).status).toBe(409);
    expect((await POST(publisher('sync','POST',{novel:novelData(),chapters:[{...chapter,number:2}]}))).status).toBe(409);
  });
  it('changes only supplied publisher metadata and preserves website images, counters and other state',async()=>{
    const before={...novelData(),coverUrl:'/covers/portrait.webp',backgroundUrl:'/covers/landscape.webp',followers:7,rightsStatus:'VERIFIED',audioReleaseStatus:'UPDATING',updatedAt:'2026-12-07T00:00:00Z'};
    const overrides={title:'Tên quản trị',alternativeTitle:null,genres:['Huyền huyễn'],tags:[],updatedAt:'2026-12-06T00:00:00Z'};
    store.sql.prepare('UPDATE novels SET data=?,admin_overrides=? WHERE id=?').run(JSON.stringify(before),JSON.stringify(overrides),NOVEL);
    await POST(request('listening/completed','POST',{chapterId:CHAPTER,novelId:NOVEL}));
    await POST(request('library','POST',{novelId:NOVEL,kind:'follow',active:true}));
    signIn(store.sql,USER_B);
    await POST(request('listening/completed','POST',{chapterId:CHAPTER,novelId:NOVEL}));
    const chapter={id:CHAPTER,novelId:NOVEL,number:1,title:'One',status:'PUBLISHED',durationSeconds:60,publishedAt:null,audioKey:AUDIO_KEY};
    const response=await POST(publisher('sync','POST',{novel:{...novelData(),author:'Tác giả từ nguồn',alternativeTitle:'Tên nguồn',listeningCount:999,followers:999,chapterCount:999,totalDurationSeconds:999},chapters:[chapter]}));
    expect(response.status).toBe(200);
    const saved=JSON.parse(String(store.sql.prepare('SELECT data FROM novels WHERE id=?').get(NOVEL)?.data));
    expect(saved).toMatchObject({title:'Tên quản trị',author:'Tác giả từ nguồn',alternativeTitle:null,genres:['Huyền huyễn'],tags:[],coverUrl:before.coverUrl,backgroundUrl:before.backgroundUrl,rightsStatus:'VERIFIED',audioReleaseStatus:'UPDATING',followers:7,listeningCount:2,chapterCount:1,audioChapterCount:1,totalDurationSeconds:60,updatedAt:before.updatedAt});
    expect(store.sql.prepare("SELECT COUNT(*) n FROM collection_items WHERE novel_id=? AND kind='follow'").get(NOVEL)?.n).toBe(1);
    expect(store.sql.prepare('SELECT COUNT(*) n FROM listening_completions').get()?.n).toBe(2);
  });
  it('keeps incoming null and arrays as JSON values and retains the newest update time',async()=>{
    store.sql.prepare("UPDATE novels SET data=json_set(data,'$.alternativeTitle','Tên cũ'),admin_overrides=? WHERE id=?").run(JSON.stringify({updatedAt:'2026-12-08T00:00:00Z'}),NOVEL);
    const chapter={id:CHAPTER,novelId:NOVEL,number:1,title:'One',status:'PUBLISHED',durationSeconds:120,publishedAt:null,audioKey:AUDIO_KEY};
    expect((await POST(publisher('sync','POST',{novel:{...novelData(),alternativeTitle:null,genres:['Tiên hiệp','Huyền huyễn'],tags:[]},chapters:[chapter]}))).status).toBe(200);
    const saved=JSON.parse(String(store.sql.prepare('SELECT data FROM novels WHERE id=?').get(NOVEL)?.data));
    expect(saved).toMatchObject({alternativeTitle:null,genres:['Tiên hiệp','Huyền huyễn'],tags:[],updatedAt:'2026-12-08T00:00:00Z'});
    expect(Object.hasOwn(saved,'alternativeTitle')).toBe(true);
  });
  it('initializes a new publisher novel from real chapters with no imported social counters',async()=>{
    const novelId='10000000-0000-4000-8000-000000000099',chapterId='20000000-0000-4000-8000-000000000099';
    const key=`${novelId}/${chapterId}/${'e'.repeat(64)}.mp3`;
    await storage.bucket.put(key,new Uint8Array([1]));
    const chapter={id:chapterId,novelId,number:1,title:'One',status:'PUBLISHED',durationSeconds:30,publishedAt:null,audioKey:key};
    expect((await POST(publisher('sync','POST',{novel:{...novelData(novelId),listeningCount:999,followers:999,chapterCount:999,totalDurationSeconds:999},chapters:[chapter]}))).status).toBe(200);
    const saved=JSON.parse(String(store.sql.prepare('SELECT data FROM novels WHERE id=?').get(novelId)?.data));
    expect(saved).toMatchObject({listeningCount:0,followers:0,chapterCount:1,audioChapterCount:1,totalDurationSeconds:30});
  });
  it('validates upload limits, cover ownership and JSON payloads',async()=>{
    expect((await PUT(publisher('sync/audio/'+AUDIO_KEY,'PUT'))).status).toBe(413);
    expect((await POST(publisher('sync/cover','POST',{novelId:OTHER_NOVEL,key:`covers/${NOVEL}/${'a'.repeat(64)}.webp`}))).status).toBe(400);
    expect((await POST(new Request(ORIGIN+'/api/sync',{method:'POST',headers:{authorization:'Bearer qa-local-publisher'},body:'{broken'}))).status).toBe(400);
    expect((await POST(new Request(ORIGIN+'/api/sync',{method:'POST',headers:{authorization:'Bearer qa-local-publisher'},body:'a'.repeat(400001)}))).status).toBe(413);
  });
});
describe('A-STATUS: readiness, ranking and normalized failures',()=>{
  it('health checks real migrated storage; supports HEAD and rejects POST before bindings',async()=>{
    expect((await GET(request('health'))).status).toBe(200);expect(await(await HEAD(request('health','HEAD'))).text()).toBe('');
    delete runtime.env.DB;expect((await GET(request('health'))).status).toBe(503);expect((await POST(request('health','POST',{}))).status).toBe(405);
  });
  it('ranks by qualifying plays within each period and keeps the distinct listener count', async () => {
    const now = new Date().toISOString();
    const twoDaysAgo = new Date(Date.now() - 2 * 86400000).toISOString();
    const tenDaysAgo = new Date(Date.now() - 10 * 86400000).toISOString();
    const secondChapter = crypto.randomUUID();
    const hiddenChapter = crypto.randomUUID();
    seedChapter(store.sql, secondChapter, NOVEL, 'PUBLISHED', AUDIO_KEY, 3);
    seedChapter(store.sql, hiddenChapter, OTHER_NOVEL);
    const insert = store.sql.prepare('INSERT INTO listening_completions(listener,chapter_id,completed_at,playback_id) VALUES(?,?,?,?)');
    for (const [chapterId, time] of [[CHAPTER, now], [CHAPTER, now], [secondChapter, twoDaysAgo], [CHAPTER, tenDaysAgo], [CHAPTER, new Date(0).toISOString()], [DRAFT, now], [hiddenChapter, now]]) {
      insert.run('account:' + USER_A, chapterId, time, crypto.randomUUID());
    }

    for (const [period, days, listens] of [['day', 1, 2], ['week', 7, 3], ['month', 30, 4]] as const) {
      const response = await GET(request('rankings?period=' + period));
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ days, items: [{ listeners: 1, listens }] });
    }
    expect((await GET(request('rankings?period=year'))).status).toBe(400);
  });
  it('does not expose storage exception or cache errors',async()=>{
    vi.spyOn(console,'error').mockImplementation(()=>{});runtime.env.DB={prepare(){throw new Error('SECRET_DATABASE_DETAIL');}};
    const response=await GET(request('catalog'));expect(response.status).toBe(503);expect(await response.text()).not.toContain('SECRET');expect(response.headers.get('cache-control')).toBe('no-store');
  });
  it('returns 404/405 for missing route/unsupported public method',async()=>{
    expect((await GET(request('no-such'))).status).toBe(404);expect((await PUT(request('catalog','PUT'))).status).toBe(405);
  });
});
