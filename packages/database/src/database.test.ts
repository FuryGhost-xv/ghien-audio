import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import type pg from 'pg';
import { Database, LeaseLostError } from './index';
import { migrate } from './migrate';
import type { ClaimedJob } from '@ghien-audio/core';
let engine: PGlite;
let db: Database;
let actorId: string;
let voiceId: string;
// PGlite runs PostgreSQL itself, including migrations and constraints. The adapter
// serializes client transactions; deployed multi-process SKIP LOCKED behavior also
// needs real PostgreSQL verification with the optional TEST_DATABASE_URL suite.
beforeAll(async () => {
  engine = new PGlite();
  let gate = Promise.resolve();
  const query = async (sql: string, values: unknown[] = []) => {
    const result = values.length
      ? await engine.query(sql, values)
      : (await engine.exec(sql)).at(-1)!;
    return {
      rows: result?.rows ?? [],
      rowCount: Math.max(result?.affectedRows ?? 0, result?.rows.length ?? 0),
    };
  };
  const pool = {
    query,
    connect: async () => {
      const before = gate;
      let release!: () => void;
      gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      await before;
      return { query, release };
    },
    end: () => engine.close(),
  };
  db = new Database(pool as unknown as pg.Pool);
  await migrate(db.pool);
  actorId = (await db.createUser({ email: 'admin@example.test', passwordHash: 'test-hash' })).id;
  voiceId = (
    await db.createVoice({
      name: 'Test local voice',
      provider: 'local',
      providerVoiceId: 'test-voice',
    })
  ).id;
}, 30000);
afterAll(async () => {
  await db?.close();
});
async function chapter(rightsStatus: 'OWNED' | 'UNKNOWN' = 'OWNED') {
  const novel = await db.createNovel(
    {
      title: 'Test novel',
      slug: `test-${crypto.randomUUID()}`,
      sourceLanguage: 'en',
      rightsStatus,
    },
    actorId,
  );
  return {
    novel,
    chapter: await db.importChapter(
      novel.id,
      { number: 1, title: 'Arrival', rawText: 'A traveler reached the river.' },
      actorId,
    ),
  };
}
async function claim() {
  const job = await db.claimJob('test-worker', 120);
  expect(job).not.toBeNull();
  return job as ClaimedJob;
}
describe('database vertical slice', () => {
  it('rejects stale segment regeneration after text reapproval and reuses unchanged audio', async () => {
    const { chapter: ch } = await chapter();
    const textA = 'Ngày xưa có một người đi xa. '.repeat(50).trim();
    await db.saveEdit(ch.id, textA, actorId);
    await db.approveText(ch.id, actorId);
    await db.queueAudio(ch.id, { voiceId }, actorId);
    const firstJob = await claim();
    const first = await db.getAudioContext(ch.id);
    await db.completeJob(firstJob, {
      kind: 'GENERATE_AUDIO',
      segments: first.segments.map((s) => ({
        id: s.id,
        audioPath: `segments/${s.id}.wav`,
        durationMs: 1000,
      })),
      audio: { path: `chapters/${ch.id}/v1.mp3`, durationMs: 4000, bytes: 32000, format: 'mp3' },
    });
    await db.saveEdit(ch.id, textA.replace('Ngày xưa', 'Ngày nay'), actorId);
    await db.approveText(ch.id, actorId);
    await expect(db.regenerateSegment(first.segments[0]!.id, {}, actorId)).rejects.toThrow(
      /current approved text/,
    );
    await db.queueAudio(ch.id, { voiceId }, actorId);
    const secondJob = await claim();
    const second = await db.getAudioContext(ch.id);
    const changed = second.segments.filter((s) => s.status === 'PENDING');
    expect(changed).toHaveLength(1);
    expect(second.segments.filter((s) => s.status === 'READY').length).toBeGreaterThan(0);
    await db.completeJob(secondJob, {
      kind: 'GENERATE_AUDIO',
      segments: changed.map((s) => ({
        id: s.id,
        audioPath: `segments/${s.id}-v2.wav`,
        durationMs: 1000,
      })),
      audio: { path: `chapters/${ch.id}/v2.mp3`, durationMs: 4000, bytes: 32000, format: 'mp3' },
    });
    await db.approveAudio(ch.id, actorId);
  });
  it('applies versioned prompt seeds and migrations idempotently', async () => {
    expect(await migrate(db.pool)).toEqual([]);
    const counts = await db.query<{ count: string }>('SELECT count(*) FROM prompt_variables');
    expect(Number(counts.rows[0]!.count)).toBeGreaterThan(7);
  });
  it('fences stale owners, retries and commits one translation result', async () => {
    const fixture = await chapter();
    const queued = await db.queueTranslation(fixture.chapter.id, actorId, 'translation-request');
    expect((await db.queueTranslation(fixture.chapter.id, actorId)).id).toBe(queued.id);
    const stale = await claim();
    await db.query("UPDATE jobs SET lease_expires_at=now()-interval '1 second' WHERE id=$1", [
      stale.id,
    ]);
    const active = await claim();
    expect(active.id).toBe(stale.id);
    expect(active.leaseToken).not.toBe(stale.leaseToken);
    await expect(
      db.completeJob(stale, { kind: 'TRANSLATE', text: 'Không hợp lệ' }),
    ).rejects.toBeInstanceOf(LeaseLostError);
    await db.completeJob(active, {
      kind: 'TRANSLATE',
      text: 'Một lữ khách đến bên sông.',
      summary: 'Lữ khách đến sông.',
    });
    await expect(
      db.completeJob(active, { kind: 'TRANSLATE', text: 'Bản trùng lặp' }),
    ).rejects.toBeInstanceOf(LeaseLostError);
    expect((await db.getStudio(fixture.chapter.id)).versions).toHaveLength(1);
    expect((await db.queueTranslation(fixture.chapter.id, actorId, 'translation-request')).id).toBe(
      queued.id,
    );
    expect((await db.getChapter(fixture.chapter.id)).status).toBe('TRANSLATED');
  });
  it('runs edit → text approval → segmented audio → QC → publish → progress', async () => {
    const { novel, chapter: ch } = await chapter();
    await db.saveEdit(
      ch.id,
      'Một buổi sáng bình yên. Người lữ khách dừng lại bên bờ sông.',
      actorId,
    );
    await db.approveText(ch.id, actorId);
    const queued = await db.queueAudio(ch.id, { voiceId, speed: 1 }, actorId);
    const job = await claim();
    expect(job.id).toBe(queued.id);
    const context = await db.getAudioContext(ch.id);
    expect(context.segments.length).toBeGreaterThan(0);
    await expect(db.publish(ch.id, actorId)).rejects.toThrow();
    await db.completeJob(job, {
      kind: 'GENERATE_AUDIO',
      segments: context.segments.map((s) => ({
        id: s.id,
        audioPath: `private/${s.id}.wav`,
        durationMs: 1000,
      })),
      audio: {
        path: `novels/${novel.id}/chapters/${ch.id}/v1.mp3`,
        durationMs: 3000,
        bytes: 24000,
        format: 'mp3',
      },
    });
    expect(await db.getPublicCatalog()).toEqual([]);
    await db.approveAudio(ch.id, actorId);
    await db.publish(ch.id, actorId);
    const published = await db.getPublicNovel(novel.slug);
    expect(published.chapters).toHaveLength(1);
    expect(JSON.stringify(published)).not.toContain('Một buổi sáng');
    expect(JSON.stringify(published)).not.toContain('A traveler');
    await db.saveProgress('anonymous-test', {
      novelId: novel.id,
      chapterId: ch.id,
      positionSeconds: 999,
      durationSeconds: 999,
    });
    expect((await db.getLibrary('anonymous-test')).progress[0]!.positionSeconds).toBe(3);
    expect(await db.toggleFollow('anonymous-test', novel.id, true)).toBe(true);
    expect((await db.getLibrary('anonymous-test')).following).toHaveLength(1);
  });
  it('blocks publication without rights and hides approved text after edits', async () => {
    const { chapter: ch } = await chapter('UNKNOWN');
    await db.saveEdit(ch.id, 'Đoạn văn đã duyệt.', actorId);
    await db.approveText(ch.id, actorId);
    await expect(db.publish(ch.id, actorId)).rejects.toThrow(/rights/i);
    await db.saveEdit(ch.id, 'Bản sửa chưa được duyệt.', actorId);
    expect((await db.getStudio(ch.id)).approvedText).toBe('');
  });
  it('cancellation invalidates leases; standalone preview has no chapter', async () => {
    const queued = await db.queuePreview({ text: 'Xin chào.', voiceId }, actorId);
    const job = await claim();
    expect(job.id).toBe(queued.id);
    expect(job.payload.chapterId).toBeUndefined();
    await db.cancelJob(job.id, actorId);
    await expect(db.heartbeat(job)).rejects.toBeInstanceOf(LeaseLostError);
    await expect(
      db.completeJob(job, { kind: 'PREVIEW', path: 'preview.mp3', durationMs: 500 }),
    ).rejects.toBeInstanceOf(LeaseLostError);
  });
  it('retries with backoff then reaches the maximum attempts', async () => {
    const preview = await db.queuePreview({ text: 'Thử lại.', voiceId }, actorId);
    for (let attempt = 1; attempt <= 3; attempt++) {
      const job = await claim();
      expect(job.id).toBe(preview.id);
      expect(job.attempts).toBe(attempt);
      await db.failJob(job, new Error('Provider offline'));
      if (attempt < 3) {
        expect(await db.claimJob('early-worker')).toBeNull();
        await db.query("UPDATE jobs SET available_at=now()-interval '1 second' WHERE id=$1", [
          preview.id,
        ]);
      }
    }
    expect((await db.getJob(preview.id)).status).toBe('FAILED');
    const retry = await db.retryJob(preview.id, actorId);
    expect(retry.id).not.toBe(preview.id);
    await db.cancelJob(retry.id, actorId);
  });
});
