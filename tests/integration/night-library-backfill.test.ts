import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { backfillNightLibrary } from '../../db/backfill-night-library';
import { readCatalog, readCatalogPage } from '../../features/catalog/server/read-model';
import { readNovelDetail } from '../../features/novels/server/read-model';
import { GET } from '../../app/api/[...path]/route';
import { createDatabase, createBucket, seedNovel, seedChapter, seedUser, signIn, NOVEL, USER_A } from '../support/storage';
import { request, runtime } from '../support/runtime';

const libraryId = '8f034d17-114d-48bd-a9fd-1bcaf0000150';
const marker = 'night_library_database_v1';
const chapterId = (number: number) => '8f034d17-114d-48bd-a9fd-' + String(number).padStart(12, '0');
let store: ReturnType<typeof createDatabase>;
beforeEach(() => {
  store = createDatabase();
  store.sql.prepare('DELETE FROM site_settings WHERE key=?').run(marker);
  Object.assign(runtime.env, { DB: store.db, BUCKET: createBucket().bucket });
});
afterEach(() => store.close());

describe('night library one-time database backfill', () => {
  it('imports the same URL and 150 empty chapters through initialization, visible in admin and public once', async () => {
    seedNovel(store.sql);
    const original = store.sql.prepare('SELECT * FROM novels WHERE id=?').get(NOVEL);
    seedUser(store.sql, USER_A, 'ADMIN'); signIn(store.sql);
    const response = await GET(request('admin/dashboard'));
    expect(response.status).toBe(200);
    const dashboard = await response.json() as { novels: { id: string; chapterCount: number }[] };
    expect(dashboard.novels.filter(n => n.id === libraryId)).toEqual([expect.objectContaining({ chapterCount: 150 })]);
    const detail = await readNovelDetail(store.db, libraryId);
    expect(detail.novel).toMatchObject({ id: libraryId, title: 'Thư Viện Sau Nửa Đêm', chapterCount: 150, audioChapterCount: 0 });
    expect(detail.chapters).toHaveLength(150);
    expect(detail.chapters.map(c => c.number)).toEqual(Array.from({ length: 150 }, (_, i) => i + 1));
    expect(detail.chapters.every(c => c.id === chapterId(c.number) && c.status === 'UPCOMING' && c.audioUrl === null && c.durationSeconds === 0)).toBe(true);
    expect(store.sql.prepare("SELECT COUNT(*) AS n FROM chapters WHERE novel_id=? AND managed_by='cloud' AND audio_key=''").get(libraryId)?.n).toBe(150);
    const catalog = await readCatalog(store.db, runtime.env.BUCKET as R2Bucket);
    expect(catalog.novels.filter(n => n.id === libraryId)).toHaveLength(1);
    expect((await readCatalogPage(store.db, 1)).total).toBe(2);
    expect(store.sql.prepare('SELECT * FROM novels WHERE id=?').get(NOVEL)).toEqual(original);
  });

  it('is atomic and idempotent when two initialization calls overlap', async () => {
    await Promise.all([backfillNightLibrary(store.db), backfillNightLibrary(store.db)]);
    await backfillNightLibrary(store.db);
    expect(store.sql.prepare('SELECT COUNT(*) AS n FROM novels').get()?.n).toBe(1);
    expect(store.sql.prepare('SELECT COUNT(*) AS n FROM chapters').get()?.n).toBe(150);
    expect(store.sql.prepare('SELECT revision FROM novels WHERE id=?').get(libraryId)?.revision).toBe(1);
  });

  it('preserves later admin changes, visibility and removed chapters without recreating them', async () => {
    await backfillNightLibrary(store.db);
    store.sql.prepare("UPDATE novels SET data=json_set(data,'$.title','Tên đã sửa','$.backgroundUrl','/new-background.webp'),visible=0,revision=2 WHERE id=?").run(libraryId);
    store.sql.prepare('DELETE FROM chapters WHERE id=?').run(chapterId(150));
    const changed = store.sql.prepare('SELECT * FROM novels WHERE id=?').get(libraryId);
    await backfillNightLibrary(store.db);
    expect(store.sql.prepare('SELECT * FROM novels WHERE id=?').get(libraryId)).toEqual(changed);
    expect(store.sql.prepare('SELECT COUNT(*) AS n FROM chapters').get()?.n).toBe(149);
    await expect(readNovelDetail(store.db, libraryId)).rejects.toMatchObject({ status: 404 });
    expect((await readCatalogPage(store.db, 1)).total).toBe(0);
    store.sql.prepare('UPDATE novels SET visible=1 WHERE id=?').run(libraryId);
    expect((await readNovelDetail(store.db, libraryId)).novel.title).toBe('Tên đã sửa');
  });

  it('rolls back on an unexpected chapter ID collision and preserves the other story', async () => {
    seedNovel(store.sql);
    seedChapter(store.sql, chapterId(1), NOVEL, 'UPCOMING', '', 1);
    const before = store.sql.prepare('SELECT * FROM chapters').all();
    await expect(backfillNightLibrary(store.db)).rejects.toThrow(/UNIQUE/);
    expect(store.sql.prepare('SELECT id FROM novels WHERE id=?').get(libraryId)).toBeUndefined();
    expect(store.sql.prepare('SELECT key FROM site_settings WHERE key=?').get(marker)).toBeUndefined();
    expect(store.sql.prepare('SELECT * FROM chapters').all()).toEqual(before);
    store.sql.prepare('DELETE FROM chapters WHERE id=?').run(chapterId(1));
    await backfillNightLibrary(store.db);
    expect((await readNovelDetail(store.db, libraryId)).chapters).toHaveLength(150);
  });

  it('never substitutes a hardcoded story when the database row is missing', async () => {
    expect((await readCatalogPage(store.db, 1)).total).toBe(0);
    await expect(readNovelDetail(store.db, libraryId)).rejects.toMatchObject({ status: 404 });
  });
});
