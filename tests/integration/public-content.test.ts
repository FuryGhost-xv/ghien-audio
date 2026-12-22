import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readCatalog, readHomePage } from '../../features/catalog/server/read-model';
import { readNovelDetail } from '../../features/novels/server/read-model';
import { ensureCompactData } from '../../db/compact-data';
import { createDatabase, createBucket, seedNovel, seedChapter, NOVEL, OTHER_NOVEL, CHAPTER, DRAFT, DRAFT_KEY } from '../support/storage';

let store: ReturnType<typeof createDatabase>;
const libraryId = '8f034d17-114d-48bd-a9fd-1bcaf0000150';
beforeEach(() => { store = createDatabase(); seedNovel(store.sql); seedNovel(store.sql, OTHER_NOVEL, 0); seedChapter(store.sql); seedChapter(store.sql, DRAFT, NOVEL, 'DRAFT', DRAFT_KEY, 2); });
afterEach(() => store.close());
describe('public server-rendered content', () => {
  it('returns the same visible homepage catalog, paging and ranking by plays', async () => {
    await ensureCompactData(store.db);
    seedNovel(store.sql, libraryId, 1, 'Thư Viện Sau Nửa Đêm');
    const insert = store.sql.prepare("INSERT INTO listening_completions(listener,chapter_id,completed_at,playback_id) VALUES('reader',?,?,?)");
    insert.run(CHAPTER, new Date().toISOString(), crypto.randomUUID());
    insert.run(CHAPTER, new Date().toISOString(), crypto.randomUUID());
    const home = await readHomePage(store.db, createBucket().bucket);
    expect(home.catalog.novels.map(n => n.id)).toEqual([libraryId, NOVEL]);
    expect(home.all.novels.find(n => n.id === libraryId)).toMatchObject({ title: 'Thư Viện Sau Nửa Đêm' });
    expect(home.all.total).toBe(2); expect(home.all.pageSize).toBe(45);
    expect(home.rankings.items[0]).toMatchObject({ listens: 2, listeners: 1 });
    expect(JSON.stringify(home)).not.toContain('password_hash');
    expect((await readCatalog(store.db, createBucket().bucket, 'DUONG')).novels.map(n => n.id)).toEqual([NOVEL]);
    expect((await readCatalog(store.db, createBucket().bucket, 'thu vien sau nua dem')).novels.map(n => n.id)).toEqual([libraryId]);
    expect((await readCatalog(store.db, createBucket().bucket, 'missing')).novels).toEqual([]);
  });
  it('preserves explicit homepage settings and paging counts beyond the 200-item discovery cap', async () => {
    for (let i = 3; i <= 205; i++) seedNovel(store.sql, `10000000-0000-4000-8000-${String(i).padStart(12, '0')}`);
    store.sql.prepare("INSERT INTO site_settings(key,value,updated_at) VALUES('home_recent',?,'2026-10-14T00:00:00Z')").run(JSON.stringify({ mode: 'manual', ids: [NOVEL] }));
    const home = await readHomePage(store.db, createBucket().bucket);
    expect(home.catalog.novels).toHaveLength(200);
    expect(home.all.total).toBe(204); expect(home.all.novels).toHaveLength(45);
    expect(home.catalog.homeRecent).toEqual({ mode: 'manual', ids: [NOVEL] });
  });
  it('never exposes hidden novels, unpublished chapters or chapter records without audio', async () => {
    expect((await readNovelDetail(store.db, NOVEL)).chapters.map(c => c.id)).toEqual([CHAPTER]);
    await expect(readNovelDetail(store.db, OTHER_NOVEL)).rejects.toMatchObject({ status: 404 });
    await expect(readNovelDetail(store.db, 'not-an-id')).rejects.toThrow();
  });
  it('remembers completed readiness and retries after an initialization failure', async () => {
    const failure = new Error('D1 temporarily unavailable');
    let fails = true, calls = 0;
    const db = { prepare() { calls++; return { bind() { return { first: async () => { if (fails) throw failure; return { key: 'compact_database_v1' }; } }; } }; } } as unknown as D1Database;
    await expect(ensureCompactData(db)).rejects.toThrow(failure);
    fails = false;
    await Promise.all([ensureCompactData(db), ensureCompactData(db)]);
    await ensureCompactData(db);
    expect(calls).toBe(5);
  });
  it('does not reuse a pending initialization for a later request', async () => {
    const marker = { key: 'compact_database_v1' };
    let releaseFirst!: (value: typeof marker) => void;
    let calls = 0;
    const db = {
      prepare() {
        return {
          bind() {
            return {
              first() {
                calls++;
                if (calls === 1) return new Promise<typeof marker>(resolve => { releaseFirst = resolve; });
                return Promise.resolve(marker);
              },
            };
          },
        };
      },
    } as unknown as D1Database;
    const first = ensureCompactData(db);
    const second = ensureCompactData(db);
    const queriesWhileFirstPending = calls;
    releaseFirst(marker);
    await Promise.all([first, second]);
    expect(queriesWhileFirstPending).toBe(2);
    await ensureCompactData(db);
    expect(calls).toBe(4);
  });
});
