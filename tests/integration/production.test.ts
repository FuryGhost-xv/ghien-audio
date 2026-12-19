import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWaveFile } from '../../features/production/domain/text-chunks';
import { listProduction, readProductionAudio } from '../../features/production/server/studio';
import { createBucket, createDatabase, NOVEL, seedNovel, seedUser, USER_A } from '../support/storage';
import { request } from '../support/runtime';

let store: ReturnType<typeof createDatabase>, storage: ReturnType<typeof createBucket>;
const readyId = '40000000-0000-4000-8000-000000000001';
const draftId = '40000000-0000-4000-8000-000000000002';
const key = 'legacy/audio.wav';
const wave = createWaveFile([new Uint8Array([1, 2, 3, 4])]);
let before: unknown;

beforeEach(() => {
  store = createDatabase(); storage = createBucket(); seedNovel(store.sql); seedUser(store.sql, USER_A, 'ADMIN');
  const insert = store.sql.prepare(`INSERT INTO production_projects(id,novel_id,chapter_id,chapter_number,title,source_language,source_text,translated_text,voice,status,audio_key,duration_seconds,created_by,created_at,updated_at)
    VALUES(?,?,?,?,?,'Tiếng Anh','Original source','Bản dịch trước đây','cosyvoice',?,?,1,?,'2026-01-01','2026-01-01')`);
  insert.run(readyId, NOVEL, '50000000-0000-4000-8000-000000000001', 1, 'Audio sẵn sàng', 'AUDIO_READY', key, USER_A);
  insert.run(draftId, NOVEL, '50000000-0000-4000-8000-000000000002', 2, 'Bản chưa tạo audio', 'DRAFT', '', USER_A);
  storage.objects.set(key, { bytes: wave }); vi.spyOn(storage.bucket, 'put'); vi.spyOn(storage.bucket, 'delete');
  before = store.sql.prepare('SELECT total_changes() n').get()?.n;
});
afterEach(() => {
  expect(store.sql.prepare('SELECT total_changes() n').get()?.n).toBe(before);
  expect(storage.bucket.put).not.toHaveBeenCalled(); expect(storage.bucket.delete).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled(); store.close();
});

describe('I-PRODUCTION: preserve legacy read/download without mutation', () => {
  it('lists only ready legacy audio and omits original/translated content from summaries', async () => {
    const listed = await listProduction(store.db);
    expect('legacyProjects' in listed ? listed.legacyProjects : []).toEqual([expect.objectContaining({ id: readyId, voice: 'cosyvoice', audioReady: true })]);
    const summary = 'legacyProjects' in listed ? listed.legacyProjects?.[0] : undefined;
    expect(summary).not.toHaveProperty('sourceText'); expect(summary).not.toHaveProperty('translatedText'); expect(summary).not.toHaveProperty('voiceInstructions');
  });
  it('retains read access to existing drafts without migrating or resuming them', async () => {
    expect(await listProduction(store.db, draftId)).toMatchObject({ project: { id: draftId, status: 'DRAFT', audioReady: false, sourceText: 'Original source', translatedText: 'Bản dịch trước đây' } });
  });
  it('downloads existing WAV bytes even when the voice provider is retired', async () => {
    const response = await readProductionAudio(store.db, storage.bucket, request('admin/production/audio'), readyId);
    expect(response.status).toBe(200); expect(response.headers.get('content-type')).toBe('audio/wav'); expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(wave);
  });
  it('preserves HEAD and byte-range reads for existing WAV', async () => {
    const head = await readProductionAudio(store.db, storage.bucket, request('admin/production/audio', 'HEAD'), readyId);
    expect(head.headers.get('content-length')).toBe(String(wave.length)); expect(await head.text()).toBe('');
    const range = await readProductionAudio(store.db, storage.bucket, request('admin/production/audio', 'GET', undefined, { range: 'bytes=0-43' }), readyId);
    expect(range.status).toBe(206); expect(range.headers.get('content-range')).toBe('bytes 0-43/' + wave.length);
    expect(new Uint8Array(await range.arrayBuffer())).toEqual(wave.subarray(0, 44));
  });
  it('reports missing projects and unavailable audio without changing legacy records', async () => {
    await expect(listProduction(store.db, '40000000-0000-4000-8000-000000000099')).rejects.toMatchObject({ status: 404 });
    await expect(readProductionAudio(store.db, storage.bucket, request('admin/production/audio'), draftId)).rejects.toMatchObject({ status: 404 });
    storage.objects.delete(key);
    await expect(readProductionAudio(store.db, storage.bucket, request('admin/production/audio'), readyId)).rejects.toMatchObject({ status: 404 });
  });
});
