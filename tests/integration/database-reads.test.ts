import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compactStorageSummary } from '../../db/compact-data';
import { createDatabase, seedChapter, seedNovel, seedUser } from '../support/storage';

let store: ReturnType<typeof createDatabase>;
beforeEach(() => { store = createDatabase(); });
afterEach(() => store.close());

describe('database summary reads', () => {
  it('reads the current counts and readiness in one database call', async () => {
    seedNovel(store.sql); seedChapter(store.sql); seedUser(store.sql);
    store.sql.prepare('INSERT INTO site_settings(key,value,revision,updated_at) VALUES(?,?,1,?)')
      .run('compact_database_v1', '{}', new Date().toISOString());
    store.sql.exec('CREATE TABLE _cf_metadata(value TEXT); CREATE TABLE test_migrations(value TEXT)');
    const batch = vi.spyOn(store.db, 'batch');

    const summary = await compactStorageSummary(store.db);

    expect(batch).toHaveBeenCalledTimes(1);
    expect(batch.mock.calls[0][0]).toHaveLength(3);
    expect(summary).toMatchObject({ ready: true, progressStorage: 'account-and-device', completionStorage: 'cloud',
      totals: { users: 1, novels: 1, chapters: 1, collections: 0, listItems: 0, favorites: 0,
        following: 0, completedChapters: 0, comments: 0 } });
    expect(summary.tables).toContain('novels');
    expect(summary.tables).not.toContain('_cf_metadata');
    expect(summary.tables).not.toContain('test_migrations');
    expect(summary.tableCount).toBe(summary.tables.length);
    expect(summary.tables).toEqual([...summary.tables].sort());
  });

  it('keeps empty database counts and missing readiness unchanged', async () => {
    const summary = await compactStorageSummary(store.db);
    expect(summary.ready).toBe(false);
    expect(Object.values(summary.totals!)).toEqual(Array(9).fill(0));
  });
});
