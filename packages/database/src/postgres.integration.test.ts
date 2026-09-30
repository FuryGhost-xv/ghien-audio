import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { describe, beforeAll, afterAll, it, expect } from 'vitest';
import { Database, LeaseLostError } from './index';
import { migrate } from './migrate';

// Set this to an isolated PostgreSQL test database. Every run uses a fresh schema;
// no application tables are modified. PGlite cannot verify independent sessions.
describe.skipIf(!process.env.TEST_DATABASE_URL)('PostgreSQL competing worker sessions', () => {
  let db: Database;
  let admin: pg.Pool;
  let actorId: string;
  let voiceId: string;
  const schema = `ghien_audio_test_${randomUUID().replaceAll('-', '')}`;
  beforeAll(async () => {
    admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 1 });
    await admin.query(`CREATE SCHEMA "${schema}"`);
    db = new Database(
      new pg.Pool({
        connectionString: process.env.TEST_DATABASE_URL,
        options: `-c search_path=${schema},public`,
        max: 6,
      }),
    );
    await migrate(db.pool);
    actorId = (await db.createUser({ email: 'queue@example.test', passwordHash: 'test-only' })).id;
    voiceId = (
      await db.createVoice({ name: 'Test voice', provider: 'local', providerVoiceId: 'test' })
    ).id;
  }, 30000);
  afterAll(async () => {
    await db?.close();
    if (admin) {
      await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
      await admin.end();
    }
  });
  it('claims distinct jobs across sessions and fences a reclaimed attempt', async () => {
    await db.queuePreview({ text: 'Một.', voiceId }, actorId);
    await db.queuePreview({ text: 'Hai.', voiceId }, actorId);
    const [first, second] = await Promise.all([
      db.claimJob('worker-one'),
      db.claimJob('worker-two'),
    ]);
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(first!.id).not.toBe(second!.id);
    await db.query("UPDATE jobs SET lease_expires_at=now()-interval '1 second' WHERE id=$1", [
      first!.id,
    ]);
    const reclaimed = await db.claimJob('worker-three');
    expect(reclaimed!.id).toBe(first!.id);
    expect(reclaimed!.leaseToken).not.toBe(first!.leaseToken);
    await expect(
      db.completeJob(first!, { kind: 'PREVIEW', path: 'stale.mp3', durationMs: 1000 }),
    ).rejects.toBeInstanceOf(LeaseLostError);
    const completion = await Promise.allSettled([
      db.completeJob(reclaimed!, { kind: 'PREVIEW', path: 'current.mp3', durationMs: 1000 }),
      db.completeJob(reclaimed!, { kind: 'PREVIEW', path: 'duplicate.mp3', durationMs: 1000 }),
    ]);
    expect(completion.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const logs = await db.query<{ count: string }>(
      "SELECT count(*) FROM job_logs WHERE job_id=$1 AND event='completed'",
      [first!.id],
    );
    expect(Number(logs.rows[0]!.count)).toBe(1);
    await db.cancelJob(second!.id, actorId);
    await expect(db.heartbeat(second!)).rejects.toBeInstanceOf(LeaseLostError);
  });
});
