import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, HEAD, POST, PUT } from '../../app/api/[...path]/route';
import { MAX_COVER_BYTES } from '../../features/admin/server/admin-covers';
import { recordListeningCompletion } from '../../features/listening/server/listening-completions';
import type { AdminNovel } from '../../features/admin/types';
import { createDatabase, createBucket, seedNovel, seedChapter, seedUser, signIn, novelData, NOVEL, OTHER_NOVEL, CHAPTER, AUDIO_KEY, USER_A, USER_B } from '../support/storage';
import { ORIGIN, request, runtime } from '../support/runtime';

// Real 2x3 raster fixtures generated once with the existing sharp installation; no network or test-time conversion.
const png = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVQImWNQOhqndDSOAYUCAE6oB58qPfmQAAAAAElFTkSuQmCC', 'base64'));
const jpeg = new Uint8Array(Buffer.from('/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAADAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAT/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAIlj/9k=', 'base64'));
const webp = new Uint8Array(readFileSync(new URL('../fixtures/profile.webp', import.meta.url)));
const landscape = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAJCAIAAAC0SDtlAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAFUlEQVQYlWOQ8bcmCTGMavAfDKEEAGIpXWFu1pCsAAAAAElFTkSuQmCC', 'base64'));
let store: ReturnType<typeof createDatabase>, storage: ReturnType<typeof createBucket>;

beforeEach(() => {
  store = createDatabase(); storage = createBucket();
  Object.assign(runtime.env, { DB: store.db, BUCKET: storage.bucket, PUBLISH_TOKEN: 'qa-local-publisher' });
  seedNovel(store.sql); seedNovel(store.sql, OTHER_NOVEL, 0);
  seedUser(store.sql, USER_A, 'ADMIN'); seedUser(store.sql, USER_B); signIn(store.sql);
});
afterEach(() => store.close());

function upload(bytes = png, type = 'image/png', revision: string | null = '1', novelId = NOVEL, extra: Record<string, string> = {}) {
  return new Request(`${ORIGIN}/api/admin/novels/${novelId}/cover`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': type, ...(revision === null ? {} : { 'x-novel-revision': revision }), ...extra },
    body: new Blob([bytes as BlobPart]),
  });
}
const row = (id = NOVEL) => store.sql.prepare('SELECT data,admin_overrides,status,revision FROM novels WHERE id=?').get(id)!;

describe('admin cover uploads with real SQLite and R2 adapters', () => {
  it.each(['cover', 'background'] as const)('updates only %s while listeners complete and follow during upload', async kind => {
    seedChapter(store.sql);
    store.sql.prepare("UPDATE novels SET data=json_set(data,'$.coverUrl','/old-portrait.webp','$.backgroundUrl','/old-landscape.webp','$.followers',77),admin_overrides=json_object('author','Tên riêng') WHERE id=?").run(NOVEL);
    const before = JSON.parse(String(row().data));
    const put = storage.bucket.put.bind(storage.bucket);
    vi.spyOn(storage.bucket, 'put').mockImplementationOnce(async (...args) => {
      const object = await put(...args);
      await recordListeningCompletion(store.db, 'account:' + USER_A, { novelId: NOVEL, chapterId: CHAPTER });
      await recordListeningCompletion(store.db, 'account:' + USER_B, { novelId: NOVEL, chapterId: CHAPTER });
      expect((await POST(request('library', 'POST', { novelId: NOVEL, kind: 'follow', active: true }))).status).toBe(200);
      return object;
    });
    const response = await POST(new Request(`${ORIGIN}/api/admin/novels/${NOVEL}/${kind}`, {
      method: 'POST', headers: { origin: ORIGIN, 'content-type': 'image/png', 'x-novel-revision': '1' }, body: new Blob([landscape]),
    }));
    expect(response.status).toBe(200);
    const { novel } = await response.json() as { novel: AdminNovel };
    const field = kind === 'cover' ? 'coverUrl' : 'backgroundUrl';
    expect(novel[field]).toMatch(/^\/api\/media\/covers\//);
    expect(JSON.parse(String(row().data))).toEqual({ ...before, [field]: novel[field], listeningCount: 2 });
    expect(novel.listeningCount).toBe(2);
    expect(novel.followers).toBe(77);
    expect(JSON.parse(String(row().admin_overrides))).toEqual({ author: 'Tên riêng', [field]: novel[field] });
    expect(store.sql.prepare("SELECT COUNT(*) n FROM collection_items WHERE kind='follow'").get()?.n).toBe(1);
    expect(store.sql.prepare('SELECT COUNT(*) n FROM listening_completions').get()?.n).toBe(2);
    expect((await GET(new Request(ORIGIN + novel[field]))).status).toBe(200);
  });

  it('validates landscape orientation and restricts unpublished background previews to admins', async () => {
    const backgroundRequest = (bytes: Uint8Array) => new Request(`${ORIGIN}/api/admin/novels/${OTHER_NOVEL}/background`, {
      method: 'POST', headers: { origin: ORIGIN, 'content-type': 'image/png', 'x-novel-revision': '1' }, body: new Blob([bytes as BlobPart]),
    });
    expect((await POST(backgroundRequest(png))).status).toBe(400);
    expect(storage.objects.size).toBe(0);
    const response = await POST(backgroundRequest(landscape));
    expect(response.status).toBe(200);
    const { novel } = await response.json() as { novel: AdminNovel };
    expect((await GET(new Request(ORIGIN + novel.backgroundUrl))).status).toBe(404);
    const path = `admin/novels/${OTHER_NOVEL}/background`;
    const preview = await GET(request(path));
    expect(preview.status).toBe(200);
    expect(preview.headers.get('cache-control')).toBe('private, no-store');
    expect(new Uint8Array(await preview.arrayBuffer())).toEqual(landscape);
    const head = await HEAD(request(path, 'HEAD'));
    expect(head.headers.get('content-length')).toBe(String(landscape.length));
    expect(await head.text()).toBe('');
    signIn(store.sql, USER_B);
    expect((await GET(request(path))).status).toBe(403);
    expect((await POST(backgroundRequest(landscape))).status).toBe(403);
    runtime.cookies.clear();
    expect((await GET(request(path))).status).toBe(401);
  });
  it.each([
    ['png', 'image/png', png], ['jpg', 'image/jpeg', jpeg], ['webp', 'image/webp', webp],
  ] as const)('preserves original %s bytes, metadata, visibility, overrides and audit', async (extension, type, bytes) => {
    const oldKey = `covers/${NOVEL}/${'a'.repeat(64)}.webp`;
    await storage.bucket.put(oldKey, webp);
    store.sql.prepare("UPDATE novels SET data=json_set(data,'$.coverUrl',?),admin_overrides=? WHERE id=?")
      .run('/api/media/' + oldKey, JSON.stringify({ author: 'Tên đã sửa' }), NOVEL);
    const response = await POST(upload(bytes, type));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    const data = await response.json() as { novel: AdminNovel };
    const key = data.novel.coverUrl!.slice(11);
    expect(key).toMatch(new RegExp(`^covers/${NOVEL}/[a-f0-9]{64}\\.${extension}$`));
    expect(data.novel).toMatchObject({ id: NOVEL, title: novelData().title, visible: true, revision: 2, updatedAt: novelData().updatedAt });
    expect(storage.objects.get(key)?.bytes).toEqual(bytes);
    expect(storage.objects.get(key)?.httpMetadata?.contentType).toBe(type);
    expect(storage.objects.has(oldKey)).toBe(true);
    expect(JSON.parse(String(row().admin_overrides))).toEqual({ author: 'Tên đã sửa', coverUrl: data.novel.coverUrl });
    expect(store.sql.prepare('SELECT action,details FROM admin_audit').get()).toMatchObject({ action: 'novel.cover', details: JSON.stringify({ before: '/api/media/' + oldKey, after: data.novel.coverUrl }) });
    const publicImage = await GET(request('media/' + key));
    expect(publicImage.status).toBe(200);
    expect(publicImage.headers.get('content-type')).toBe(type);
    expect(publicImage.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await publicImage.arrayBuffer())).toEqual(bytes);
  });

  it('accepts revision zero on a newly created hidden novel and previews it only for admins', async () => {
    const created = await POST(request('admin/novels', 'POST', { title: 'Truyện mới có bìa', author: 'Tác giả', sourceLanguage: 'vi' }));
    const { novel } = await created.json() as { novel: AdminNovel };
    const response = await POST(upload(png, 'image/png', '0', novel.id));
    expect(response.status).toBe(200);
    const saved = await response.json() as { novel: AdminNovel };
    expect(saved.novel).toMatchObject({ visible: false, revision: 1 });
    const key = saved.novel.coverUrl!.slice(11), path = `admin/novels/${novel.id}/cover`;
    expect((await GET(request('media/' + key))).status).toBe(404);
    const preview = await GET(request(path));
    expect(preview.status).toBe(200);
    expect(preview.headers.get('cache-control')).toBe('private, no-store');
    expect(preview.headers.get('content-type')).toBe('image/png');
    expect(new Uint8Array(await preview.arrayBuffer())).toEqual(png);
    const head = await HEAD(request(path, 'HEAD'));
    expect(head.headers.get('content-length')).toBe(String(png.length));
    expect(await head.text()).toBe('');
    signIn(store.sql, USER_B);
    expect((await GET(request(path))).status).toBe(403);
    runtime.cookies.clear();
    expect((await GET(request(path))).status).toBe(401);
  });

  it('rejects unauthenticated/listener uploads, cross-origin writes and unsupported methods', async () => {
    runtime.cookies.clear(); expect((await POST(upload())).status).toBe(401);
    signIn(store.sql, USER_B); expect((await POST(upload())).status).toBe(403);
    signIn(store.sql);
    expect((await POST(upload(png, 'image/png', '1', NOVEL, { origin: 'https://evil.invalid' }))).status).toBe(403);
    expect((await POST(upload(png, 'image/png', '1', NOVEL, { 'sec-fetch-site': 'cross-site' }))).status).toBe(403);
    expect((await PUT(request(`admin/novels/${NOVEL}/cover`, 'PUT'))).status).toBe(405);
    expect(storage.objects.size).toBe(0);
    expect(row().revision).toBe(1);
  });

  it.each([null, '', '-1', '1.5', '9007199254740992'])('requires a safe integer revision header: %s', async revision => {
    expect((await POST(upload(png, 'image/png', revision))).status).toBe(400);
    expect(storage.objects.size).toBe(0);
  });

  it('rejects stale, missing and malformed novel identifiers before creating an object', async () => {
    expect((await POST(upload(png, 'image/png', '0'))).status).toBe(409);
    expect((await POST(upload(png, 'image/png', '1', 'bad'))).status).toBe(400);
    expect((await POST(upload(png, 'image/png', '1', '90000000-0000-4000-8000-000000000001'))).status).toBe(404);
    expect(storage.objects.size).toBe(0);
  });

  it('bounds actual bytes even without Content-Length and rejects a misleading declared length', async () => {
    expect((await POST(upload(new Uint8Array(MAX_COVER_BYTES + 1)))).status).toBe(413);
    expect((await POST(upload(png, 'image/png', '1', NOVEL, { 'content-length': String(MAX_COVER_BYTES + 1) }))).status).toBe(413);
    expect((await POST(upload(png, 'image/png', '1', NOVEL, { 'content-length': String(png.length + 1) }))).status).toBe(400);
    expect(storage.objects.size).toBe(0);
  });

  it.each([
    ['SVG', new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'image/svg+xml'],
    ['SVG renamed PNG', new TextEncoder().encode('<svg/>'), 'image/png'],
    ['PNG announced as JPEG', png, 'image/jpeg'],
    ['JPEG announced as WebP', jpeg, 'image/webp'],
    ['truncated PNG', png.subarray(0, 32), 'image/png'],
    ['truncated JPEG', jpeg.subarray(0, jpeg.length - 2), 'image/jpeg'],
    ['truncated WebP', webp.subarray(0, 30), 'image/webp'],
  ] as const)('rejects %s without changing the stored image', async (_name, bytes, type) => {
    expect((await POST(upload(bytes, type))).status).toBe(400);
    expect(storage.objects.size).toBe(0);
    expect(row().revision).toBe(1);
  });

  it('rejects huge dimensions and APNG animation headers', async () => {
    const huge = png.slice(); new DataView(huge.buffer).setUint32(16, 8193);
    expect((await POST(upload(huge))).status).toBe(400);
    const animation = new Uint8Array(png.length + 20);
    animation.set(png.subarray(0, 33));
    new DataView(animation.buffer).setUint32(33, 8);
    animation.set(new TextEncoder().encode('acTL'), 37);
    animation.set(png.subarray(33), 53);
    expect((await POST(upload(animation))).status).toBe(400);
    expect(storage.objects.size).toBe(0);
  });

  it('rejects duplicate WebP image headers instead of trusting a later smaller frame', async () => {
    const duplicate = new Uint8Array(webp.length * 2 - 12);
    duplicate.set(webp); duplicate.set(webp.subarray(12), webp.length);
    new DataView(duplicate.buffer).setUint32(4, duplicate.length - 8, true);
    expect((await POST(upload(duplicate, 'image/webp'))).status).toBe(400);
    expect(storage.objects.size).toBe(0);
  });

  it('handles a late revision race without changing the cover/audit and removes only the new object', async () => {
    const oldKey = `covers/${NOVEL}/${'b'.repeat(64)}.webp`;
    await storage.bucket.put(oldKey, webp);
    store.sql.prepare("UPDATE novels SET data=json_set(data,'$.coverUrl',?) WHERE id=?").run('/api/media/' + oldKey, NOVEL);
    const batch = store.db.batch.bind(store.db);
    vi.spyOn(store.db, 'batch').mockImplementationOnce(statements => {
      store.sql.prepare('UPDATE novels SET revision=revision+1 WHERE id=?').run(NOVEL);
      return batch(statements);
    });
    expect((await POST(upload())).status).toBe(409);
    expect(JSON.parse(String(row().data)).coverUrl).toBe('/api/media/' + oldKey);
    expect([...storage.objects.keys()]).toEqual([oldKey]);
    expect(store.sql.prepare('SELECT COUNT(*) n FROM admin_audit').get()?.n).toBe(0);
  });

  it('keeps an object on an uncertain database failure instead of risking a committed cover', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(store.db, 'batch').mockRejectedValueOnce(new Error('uncertain database result'));
    expect((await POST(upload())).status).toBe(503);
    expect(storage.objects.size).toBe(1);
    expect(row().revision).toBe(1);
  });

  it('preserves the admin cover when publisher sync supplies an older URL', async () => {
    const result = await POST(upload());
    const { novel } = await result.json() as { novel: AdminNovel };
    await storage.bucket.put(AUDIO_KEY, new Uint8Array([1, 2, 3]));
    const sync = await POST(request('sync', 'POST', {
      novel: { ...novelData(), coverUrl: '/covers/old.webp' },
      chapters: [{ id: CHAPTER, novelId: NOVEL, number: 1, title: 'Một', status: 'PUBLISHED', durationSeconds: 1, publishedAt: null, audioKey: AUDIO_KEY }],
    }, { authorization: 'Bearer qa-local-publisher' }));
    expect(sync.status).toBe(200);
    expect(JSON.parse(String(row().data)).coverUrl).toBe(novel.coverUrl);
  });

  it('preserves the admin cover when the dedicated publisher cover endpoint runs later', async () => {
    const response = await POST(upload());
    const { novel } = await response.json() as { novel: AdminNovel };
    const publisherKey = `covers/${NOVEL}/${'d'.repeat(64)}.webp`;
    const uploaded = await PUT(new Request(ORIGIN + '/api/sync/covers/' + publisherKey, {
      method: 'PUT', headers: { authorization: 'Bearer qa-local-publisher', 'content-length': String(webp.length) }, body: new Blob([webp as BlobPart]),
    }));
    expect(uploaded.status).toBe(200);
    const sync = await POST(request('sync/cover', 'POST', { novelId: NOVEL, key: publisherKey }, { authorization: 'Bearer qa-local-publisher' }));
    expect(sync.status).toBe(200);
    expect(JSON.parse(String(row().data)).coverUrl).toBe(novel.coverUrl);
    expect(JSON.parse(String(row().admin_overrides)).coverUrl).toBe(novel.coverUrl);
    expect(row().revision).toBe(3);
  });

  it('uses the correct MIME for publisher-uploaded PNG covers too', async () => {
    const key = `covers/${NOVEL}/${'c'.repeat(64)}.png`;
    const uploaded = await PUT(new Request(ORIGIN + '/api/sync/covers/' + key, {
      method: 'PUT', headers: { authorization: 'Bearer qa-local-publisher', 'content-length': String(png.length) }, body: new Blob([png]),
    }));
    expect(uploaded.status).toBe(200);
    expect(storage.objects.get(key)?.httpMetadata?.contentType).toBe('image/png');
    expect((await GET(request(`admin/novels/${OTHER_NOVEL}/cover`))).status).toBe(404);
  });
});
