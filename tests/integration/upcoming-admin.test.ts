import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { chapterManagement } from '../../features/admin/server/admin-chapters';
import { requireAdmin } from '../../features/admin/server/admin';
import { readNovelDetail } from '../../features/novels/server/read-model';
import { createDatabase, createBucket, seedNovel, seedChapter, seedUser, signIn, NOVEL, CHAPTER, DRAFT, USER_A, AUDIO_KEY } from '../support/storage';

let store: ReturnType<typeof createDatabase>, storage: ReturnType<typeof createBucket>;
const input = { id: CHAPTER, revision: 1, number: 1, title: 'Tên chương đã sửa', published: false };
beforeEach(() => {
  store = createDatabase(); storage = createBucket();
  seedNovel(store.sql); seedChapter(store.sql, CHAPTER, NOVEL, 'UPCOMING', '');
  seedUser(store.sql, USER_A, 'ADMIN'); signIn(store.sql);
});
afterEach(() => store.close());

describe('admin chapter status', () => {
  it.each([undefined, 'UPCOMING'])('keeps an upcoming chapter public after a title edit (status=%s)', async status => {
    const user = await requireAdmin(store.db);
    const result = await chapterManagement(store.db, storage.bucket, user, NOVEL, 'POST', { ...input, ...(status ? { status } : {}) });
    expect(result.novel).toMatchObject({ chapterCount: 1, audioChapterCount: 0 });
    expect(result.message).toBe('Đã lưu chương sắp ra mắt.');
    const detail = await readNovelDetail(store.db, NOVEL);
    expect(detail.chapters).toHaveLength(1);
    expect(detail.chapters[0]).toMatchObject({ id: CHAPTER, title: input.title, status: 'UPCOMING', audioUrl: null, publishedAt: null });
  });

  it('hides an upcoming chapter only when the admin explicitly chooses draft', async () => {
    const user = await requireAdmin(store.db);
    const result = await chapterManagement(store.db, storage.bucket, user, NOVEL, 'POST', { ...input, status: 'DRAFT' });
    expect(result.novel.chapterCount).toBe(0);
    expect((await readNovelDetail(store.db, NOVEL)).chapters).toEqual([]);
    const admin = await chapterManagement(store.db, storage.bucket, user, NOVEL, 'GET');
    expect(admin.chapters?.[0]).toMatchObject({ id: CHAPTER, status: 'DRAFT' });
  });

  it('creates an upcoming chapter without audio, keeping its title visible', async () => {
    const user = await requireAdmin(store.db);
    await chapterManagement(store.db, storage.bucket, user, NOVEL, 'POST', { ...input, id: DRAFT, number: 2, status: 'UPCOMING' });
    const detail = await readNovelDetail(store.db, NOVEL);
    expect(detail.novel).toMatchObject({ chapterCount: 2, audioChapterCount: 0 });
    expect(detail.chapters[1]).toMatchObject({ id: DRAFT, status: 'UPCOMING', audioUrl: null });
  });

  it('still rejects publication without audio and leaves the row unchanged', async () => {
    const user = await requireAdmin(store.db);
    await expect(chapterManagement(store.db, storage.bucket, user, NOVEL, 'POST', { ...input, published: true, status: 'PUBLISHED' })).rejects.toThrow('audio');
    expect((await readNovelDetail(store.db, NOVEL)).chapters[0].status).toBe('UPCOMING');
    expect(store.sql.prepare('SELECT revision FROM novels WHERE id=?').get(NOVEL)?.revision).toBe(1);
  });

  it.each([
    { status: 'INVALID', published: false },
    { status: 'UPCOMING', published: true },
    { status: 'DRAFT', published: true },
    { status: 'PUBLISHED', published: false },
  ])('rejects invalid or contradictory status $status/$published', async update => {
    const user = await requireAdmin(store.db);
    await expect(chapterManagement(store.db, storage.bucket, user, NOVEL, 'POST', { ...input, ...update })).rejects.toThrow();
    expect(store.sql.prepare('SELECT revision FROM novels WHERE id=?').get(NOVEL)?.revision).toBe(1);
    expect(store.sql.prepare('SELECT COUNT(*) AS n FROM admin_audit').get()?.n).toBe(0);
  });

  it('keeps saved audio private when a published chapter is changed to upcoming', async () => {
    store.sql.prepare("UPDATE chapters SET data=json_set(data,'$.status','PUBLISHED'),audio_key=? WHERE id=?").run(AUDIO_KEY, CHAPTER);
    const user = await requireAdmin(store.db);
    const result = await chapterManagement(store.db, storage.bucket, user, NOVEL, 'POST', { ...input, status: 'UPCOMING' });
    expect(result.novel).toMatchObject({ chapterCount: 1, audioChapterCount: 0, totalDurationSeconds: 0 });
    const detail = await readNovelDetail(store.db, NOVEL);
    expect(detail.chapters[0]).toMatchObject({ status: 'UPCOMING', audioUrl: null });
    const admin = await chapterManagement(store.db, storage.bucket, user, NOVEL, 'GET');
    expect(admin.chapters?.[0]).toMatchObject({ audioKey: AUDIO_KEY, audioUrl: '/api/admin/chapters/' + CHAPTER + '/audio' });
  });
});
