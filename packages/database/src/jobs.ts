import { randomUUID } from 'node:crypto';
import {
  DomainError,
  retryDelayMs,
  normalizeText,
  type ClaimedJob,
  type Job,
  type JobResult,
  type ChapterStatus,
} from '@ghien-audio/core';
import { ProductionDatabase } from './production';
import { jobColumns, lockChapter, transition, addVersion, audit, type Client } from './base';
export class LeaseLostError extends DomainError {
  constructor() {
    super('LEASE_LOST', 'The job lease expired, was cancelled or belongs to another worker.', 409);
  }
}
async function ownedJob(client: Client, job: ClaimedJob): Promise<Job> {
  const current = (
    await client.query<Job>(
      `SELECT ${jobColumns} FROM jobs WHERE id=$1 AND lease_token=$2 AND worker_id=$3 AND lease_expires_at>clock_timestamp() AND status IN('CLAIMED','PROCESSING','UPLOADING') FOR UPDATE`,
      [job.id, job.leaseToken, job.workerId],
    )
  ).rows[0];
  if (!current) throw new LeaseLostError();
  return current;
}
export class JobDatabase extends ProductionDatabase {
  async retryJob(id: string, actorId: string): Promise<Job> {
    const old = await this.getJob(id);
    if (!['FAILED', 'CANCELLED'].includes(old.status))
      throw new DomainError(
        'RETRY_NOT_ALLOWED',
        'Only failed or cancelled jobs can be retried manually.',
        409,
      );
    if (old.kind === 'TRANSLATE' && old.payload.chapterId)
      return this.queueTranslation(old.payload.chapterId, actorId);
    if (old.kind === 'GENERATE_AUDIO' && old.payload.chapterId && old.payload.voiceId)
      return this.queueAudio(
        old.payload.chapterId,
        { voiceId: old.payload.voiceId, speed: old.payload.speed },
        actorId,
      );
    if (old.kind === 'REGENERATE_SEGMENT' && old.payload.segmentId)
      return this.regenerateSegment(
        old.payload.segmentId,
        { voiceId: old.payload.voiceId, speed: old.payload.speed },
        actorId,
      );
    if (old.kind === 'PREVIEW' && old.payload.voiceId && old.payload.text)
      return this.transaction(async (c) => {
        const result = (
          await c.query<Job>(
            `INSERT INTO jobs(kind,payload,idempotency_key,created_by) VALUES('PREVIEW',$1,$2,$3) RETURNING ${jobColumns}`,
            [JSON.stringify(old.payload), randomUUID(), actorId],
          )
        ).rows[0]!;
        await audit(c, actorId, 'job.retry', 'job', result.id, { previousJobId: id });
        return result;
      });
    throw new DomainError('INVALID_JOB', 'The previous job is missing required input.');
  }
  async listJobs(limit = 100): Promise<Job[]> {
    return (
      await this.query<Job>(`SELECT ${jobColumns} FROM jobs ORDER BY created_at DESC LIMIT $1`, [
        Math.min(200, Math.max(1, limit)),
      ])
    ).rows;
  }
  async getJob(id: string): Promise<Job> {
    const job = (await this.query<Job>(`SELECT ${jobColumns} FROM jobs WHERE id=$1`, [id])).rows[0];
    if (!job) throw new DomainError('NOT_FOUND', 'Job not found', 404);
    return job;
  }
  async claimJob(workerId: string, leaseSeconds = 120): Promise<ClaimedJob | null> {
    if (!workerId || !Number.isFinite(leaseSeconds) || leaseSeconds < 1 || leaseSeconds > 3600)
      throw new DomainError('INVALID_LEASE', 'Invalid worker identifier or lease duration.');
    return this.transaction(async (c) => {
      const exhausted = await c.query<{ id: string; payload: { chapterId?: string } }>(
        "UPDATE jobs SET status='FAILED',lease_token=NULL,lease_expires_at=NULL,error='Worker lease expired after maximum attempts',updated_at=now() WHERE status IN('CLAIMED','PROCESSING','UPLOADING') AND lease_expires_at<=clock_timestamp() AND attempts>=max_attempts RETURNING id,payload",
      );
      for (const dead of exhausted.rows) {
        if (dead.payload.chapterId)
          await c.query(
            "UPDATE chapters SET status='FAILED',updated_at=now() WHERE id=$1 AND status IN('TRANSLATION_QUEUED','TRANSLATING','TTS_QUEUED','GENERATING_AUDIO')",
            [dead.payload.chapterId],
          );
        await c.query("INSERT INTO job_logs(job_id,event) VALUES($1,'lease.exhausted')", [dead.id]);
      }
      const row = (
        await c.query<ClaimedJob>(
          `WITH candidate AS (SELECT id FROM jobs WHERE attempts<max_attempts AND ((status IN('QUEUED','RETRY_WAIT') AND available_at<=clock_timestamp()) OR (status IN('CLAIMED','PROCESSING','UPLOADING') AND lease_expires_at<=clock_timestamp())) ORDER BY available_at,created_at FOR UPDATE SKIP LOCKED LIMIT 1) UPDATE jobs SET status='CLAIMED',attempts=attempts+1,worker_id=$1,lease_token=$2,lease_expires_at=clock_timestamp()+($3::double precision * interval '1 second'),updated_at=now() WHERE id=(SELECT id FROM candidate) RETURNING ${jobColumns}`,
          [workerId, randomUUID(), leaseSeconds],
        )
      ).rows[0];
      if (!row) return null;
      if (row.payload.chapterId) {
        const ch = await lockChapter(c, row.payload.chapterId);
        const target = row.kind === 'TRANSLATE' ? 'TRANSLATING' : 'GENERATING_AUDIO';
        await transition(c, ch.id, ch.status, target);
      }
      await c.query("INSERT INTO job_logs(job_id,event,data) VALUES($1,'claimed',$2)", [
        row.id,
        JSON.stringify({ workerId, attempt: row.attempts }),
      ]);
      return row;
    });
  }
  async heartbeat(job: ClaimedJob, leaseSeconds = 120): Promise<void> {
    const result = await this.query(
      "UPDATE jobs SET lease_expires_at=clock_timestamp()+($4::double precision * interval '1 second'),updated_at=now() WHERE id=$1 AND lease_token=$2 AND worker_id=$3 AND lease_expires_at>clock_timestamp() AND status IN('CLAIMED','PROCESSING','UPLOADING')",
      [job.id, job.leaseToken, job.workerId, leaseSeconds],
    );
    if (result.rowCount !== 1) throw new LeaseLostError();
  }
  async setJobProgress(
    job: ClaimedJob,
    progress: number,
    phase: 'PROCESSING' | 'UPLOADING' = 'PROCESSING',
  ): Promise<void> {
    if (!Number.isFinite(progress))
      throw new DomainError('INVALID_PROGRESS', 'Progress must be finite.');
    const result = await this.query(
      "UPDATE jobs SET progress=$4,status=$5,updated_at=now() WHERE id=$1 AND lease_token=$2 AND worker_id=$3 AND lease_expires_at>clock_timestamp() AND status IN('CLAIMED','PROCESSING','UPLOADING')",
      [
        job.id,
        job.leaseToken,
        job.workerId,
        Math.min(99, Math.max(0, Math.round(progress))),
        phase,
      ],
    );
    if (result.rowCount !== 1) throw new LeaseLostError();
  }
  async completeJob(job: ClaimedJob, result: JobResult): Promise<void> {
    await this.transaction(async (c) => {
      const current = await ownedJob(c, job);
      if (result.kind !== current.kind)
        throw new DomainError(
          'RESULT_KIND_MISMATCH',
          'Job result kind must match the claimed job.',
        );
      const chapterId = current.payload.chapterId;
      if (result.kind === 'TRANSLATE') {
        if (!chapterId || !result.text.trim())
          throw new DomainError('EMPTY_TRANSLATION', 'The worker returned no translation.');
        const ch = await lockChapter(c, chapterId);
        await addVersion(c, chapterId, 'TRANSLATION', result.text, null);
        await transition(c, ch.id, ch.status, 'TRANSLATED');
        await c.query(
          'UPDATE chapters SET approved_version_id=NULL,active_audio_id=NULL WHERE id=$1',
          [chapterId],
        );
        if (result.summary)
          await c.query(
            'INSERT INTO chapter_summaries(chapter_id,summary) VALUES($1,$2) ON CONFLICT(chapter_id) DO UPDATE SET summary=EXCLUDED.summary,updated_at=now()',
            [chapterId, result.summary],
          );
        for (const entity of (result.entities ?? []).slice(0, 200)) {
          if (!entity.sourceText.trim() || !entity.vietnameseText.trim()) continue;
          await c.query(
            `INSERT INTO novel_entities(novel_id,source_language,source_text,normalized_source,vietnamese_text,entity_type,pronunciation,first_chapter,last_chapter) SELECT $1,source_language,$2,$3,$4,$5,$6,$7,$7 FROM novels WHERE id=$1 ON CONFLICT(novel_id,normalized_source) DO UPDATE SET last_chapter=EXCLUDED.last_chapter,updated_at=now()`,
            [
              ch.novel_id,
              entity.sourceText,
              normalizeText(entity.sourceText).toLocaleLowerCase(),
              entity.vietnameseText,
              entity.entityType,
              entity.pronunciation ?? '',
              chapterId,
            ],
          );
        }
        await c.query(
          'INSERT INTO provider_cost_logs(job_id,provider,model,input_tokens,output_tokens,cost_usd) VALUES($1,$2,$3,$4,$5,$6)',
          [
            job.id,
            result.provider ?? 'local',
            result.model ?? 'unknown',
            result.inputTokens ?? 0,
            result.outputTokens ?? 0,
            result.costUsd ?? 0,
          ],
        );
      } else if (result.kind === 'GENERATE_AUDIO' || result.kind === 'REGENERATE_SEGMENT') {
        if (!chapterId)
          throw new DomainError('CHAPTER_REQUIRED', 'Audio jobs must reference a chapter.');
        const ch = await lockChapter(c, chapterId);
        if (current.payload.audioVersion !== ch.audio_version)
          throw new DomainError(
            'STALE_AUDIO_VERSION',
            'Audio generation version no longer matches.',
            409,
          );
        if (
          !result.audio.path ||
          !Number.isFinite(result.audio.durationMs) ||
          result.audio.durationMs <= 0 ||
          !Number.isFinite(result.audio.bytes) ||
          result.audio.bytes <= 0
        )
          throw new DomainError(
            'INVALID_AUDIO',
            'Audio result requires a path, duration and byte count.',
          );
        for (const segment of result.segments) {
          if (!segment.audioPath || !Number.isFinite(segment.durationMs) || segment.durationMs <= 0)
            throw new DomainError(
              'INVALID_SEGMENT',
              'Generated segments require a path and positive duration.',
            );
          const updated = await c.query(
            "UPDATE audio_segments SET audio_path=$3,duration_ms=$4,status='READY',updated_at=now() WHERE id=$1 AND chapter_id=$2",
            [segment.id, chapterId, segment.audioPath, Math.round(segment.durationMs)],
          );
          if (updated.rowCount !== 1)
            throw new DomainError('UNKNOWN_SEGMENT', 'Audio result includes an unknown segment.');
        }
        const counts = (
          await c.query<{ total: number; incomplete: number }>(
            "SELECT count(*)::int AS total,count(*) FILTER(WHERE status<>'READY' OR audio_path IS NULL OR duration_ms<=0 OR text_version_id IS DISTINCT FROM $2::uuid)::int AS incomplete FROM audio_segments WHERE chapter_id=$1",
            [chapterId, ch.approved_version_id],
          )
        ).rows[0]!;
        if (!counts.total || counts.incomplete)
          throw new DomainError(
            'INCOMPLETE_AUDIO',
            'Audio completion requires every current segment.',
          );
        const audio = (
          await c.query<{ id: string }>(
            'INSERT INTO audio_files(chapter_id,path,duration_ms,bytes,format,version) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',
            [
              chapterId,
              result.audio.path,
              Math.round(result.audio.durationMs),
              result.audio.bytes,
              result.audio.format,
              ch.audio_version,
            ],
          )
        ).rows[0]!;
        await c.query('UPDATE chapters SET active_audio_id=$2 WHERE id=$1', [chapterId, audio.id]);
        await transition(c, ch.id, ch.status, 'AUDIO_READY');
      } else if (
        result.kind === 'PREVIEW' &&
        (!result.path || !Number.isFinite(result.durationMs) || result.durationMs <= 0)
      ) {
        throw new DomainError(
          'INVALID_PREVIEW',
          'Preview requires an audio path and positive duration.',
        );
      }
      await c.query(
        "UPDATE jobs SET status='COMPLETED',progress=100,result=$2,error=NULL,lease_token=NULL,lease_expires_at=NULL,updated_at=now() WHERE id=$1",
        [job.id, JSON.stringify(result)],
      );
      await c.query("INSERT INTO job_logs(job_id,event) VALUES($1,'completed')", [job.id]);
    });
  }
  async failJob(job: ClaimedJob, error: unknown): Promise<void> {
    const message = (error instanceof Error ? error.message : String(error)).slice(0, 2000);
    await this.transaction(async (c) => {
      const current = await ownedJob(c, job);
      const terminal = current.attempts >= current.maxAttempts;
      await c.query(
        "UPDATE jobs SET status=$2,error=$3,available_at=clock_timestamp()+($4::double precision * interval '1 millisecond'),lease_token=NULL,lease_expires_at=NULL,updated_at=now() WHERE id=$1",
        [job.id, terminal ? 'FAILED' : 'RETRY_WAIT', message, retryDelayMs(current.attempts)],
      );
      if (terminal && current.payload.chapterId) {
        const ch = await lockChapter(c, current.payload.chapterId);
        await transition(c, ch.id, ch.status, 'FAILED');
      }
      await c.query('INSERT INTO job_logs(job_id,event,data) VALUES($1,$2,$3)', [
        job.id,
        terminal ? 'failed' : 'retry.scheduled',
        JSON.stringify({ message, attempt: current.attempts }),
      ]);
    });
  }
  async cancelJob(id: string, actorId: string): Promise<void> {
    await this.transaction(async (c) => {
      const job = (
        await c.query<Job>(`SELECT ${jobColumns} FROM jobs WHERE id=$1 FOR UPDATE`, [id])
      ).rows[0];
      if (!job) throw new DomainError('NOT_FOUND', 'Job not found', 404);
      if (['COMPLETED', 'FAILED', 'CANCELLED'].includes(job.status)) return;
      await c.query(
        "UPDATE jobs SET status='CANCELLED',lease_token=NULL,lease_expires_at=NULL,updated_at=now() WHERE id=$1",
        [id],
      );
      if (job.payload.chapterId) {
        const ch = await lockChapter(c, job.payload.chapterId);
        const next: ChapterStatus =
          job.kind === 'TRANSLATE'
            ? job.payload.previousStatus === 'IMPORTED'
              ? 'IMPORTED'
              : 'EDITING'
            : 'TEXT_APPROVED';
        await transition(c, ch.id, ch.status, next);
      }
      await c.query("INSERT INTO job_logs(job_id,event) VALUES($1,'cancelled')", [id]);
      await audit(c, actorId, 'job.cancel', 'job', id);
    });
  }
}
