import { randomUUID } from 'node:crypto';
import {
  DomainError,
  editedTextSchema,
  ttsSettingsSchema,
  previewSchema,
  segmentText,
  normalizeText,
  hashText,
  applyPronunciation,
  assertRights,
  type PronunciationRule,
  type Job,
  type JobKind,
  type JobPayload,
  type Voice,
  type AudioSegment,
} from '@ghien-audio/core';
import { CatalogDatabase } from './catalog';
import {
  audit,
  lockChapter,
  transition,
  addVersion,
  voiceColumns,
  segmentColumns,
  jobColumns,
  type Client,
} from './base';
export async function enqueue(
  client: Client,
  kind: JobKind,
  payload: JobPayload,
  actorId: string,
  idempotencyKey?: string,
): Promise<Job> {
  return (
    await client.query<Job>(
      `INSERT INTO jobs(kind,payload,idempotency_key,created_by) VALUES($1,$2,$3,$4) RETURNING ${jobColumns}`,
      [kind, JSON.stringify(payload), idempotencyKey ?? randomUUID(), actorId],
    )
  ).rows[0]!;
}
async function existingRequest(
  client: Client,
  key: string | undefined,
  kind: JobKind,
  chapterId: string,
): Promise<Job | null> {
  if (!key) return null;
  const job = (
    await client.query<Job>(`SELECT ${jobColumns} FROM jobs WHERE idempotency_key=$1`, [key])
  ).rows[0];
  if (!job) return null;
  if (job.kind !== kind || job.payload.chapterId !== chapterId)
    throw new DomainError(
      'IDEMPOTENCY_CONFLICT',
      'Request key is already associated with another operation.',
      409,
    );
  return job;
}
async function noActiveJob(client: Client, chapterId: string) {
  if (
    (
      await client.query(
        "SELECT 1 FROM jobs WHERE payload->>'chapterId'=$1 AND status IN('QUEUED','CLAIMED','PROCESSING','UPLOADING','RETRY_WAIT')",
        [chapterId],
      )
    ).rowCount
  )
    throw new DomainError('JOB_ACTIVE', 'A production job already exists for this chapter.', 409);
}
async function pronunciationRules(client: Client, novelId?: string): Promise<PronunciationRule[]> {
  return (
    await client.query<PronunciationRule>(
      'SELECT novel_id AS "novelId",display_text AS "displayText",spoken_text AS "spokenText",whole_word AS "wholeWord",case_sensitive AS "caseSensitive",priority FROM pronunciation_rules WHERE enabled=true AND language=\'vi\' AND (novel_id IS NULL OR novel_id=$1) ORDER BY priority',
      [novelId ?? null],
    )
  ).rows;
}
export class ProductionDatabase extends CatalogDatabase {
  async saveEdit(chapterId: string, text: string, actorId: string) {
    const edited = editedTextSchema.parse(text);
    await this.transaction(async (c) => {
      const ch = await lockChapter(c, chapterId);
      await noActiveJob(c, chapterId);
      await transition(c, chapterId, ch.status, 'EDITING');
      await addVersion(c, chapterId, 'EDITED', edited, actorId);
      await c.query(
        'UPDATE chapters SET approved_version_id=NULL,active_audio_id=NULL WHERE id=$1',
        [chapterId],
      );
      await audit(c, actorId, 'chapter.edit', 'chapter', chapterId);
    });
    return this.getStudio(chapterId);
  }
  async approveText(chapterId: string, actorId: string) {
    await this.transaction(async (c) => {
      const ch = await lockChapter(c, chapterId);
      await noActiveJob(c, chapterId);
      const version = (
        await c.query<{ text: string }>(
          "SELECT text FROM chapter_versions WHERE chapter_id=$1 AND kind IN('EDITED','TRANSLATION') ORDER BY version DESC LIMIT 1",
          [chapterId],
        )
      ).rows[0];
      if (!version)
        throw new DomainError(
          'TEXT_REQUIRED',
          'Save or translate Vietnamese text before approval.',
          409,
        );
      await transition(c, chapterId, ch.status, 'TEXT_APPROVED');
      const id = await addVersion(c, chapterId, 'APPROVED', version.text, actorId);
      await c.query('UPDATE chapters SET approved_version_id=$2,active_audio_id=NULL WHERE id=$1', [
        chapterId,
        id,
      ]);
      await audit(c, actorId, 'text.approve', 'chapter', chapterId);
    });
    return this.getStudio(chapterId);
  }
  async queueTranslation(chapterId: string, actorId: string, requestKey?: string): Promise<Job> {
    return this.transaction(async (c) => {
      const ch = await lockChapter(c, chapterId);
      const previous = await existingRequest(c, requestKey, 'TRANSLATE', chapterId);
      if (previous) return previous;
      const existing = (
        await c.query<Job>(
          `SELECT ${jobColumns} FROM jobs WHERE payload->>'chapterId'=$1 AND kind='TRANSLATE' AND status IN('QUEUED','CLAIMED','PROCESSING','RETRY_WAIT') LIMIT 1`,
          [chapterId],
        )
      ).rows[0];
      if (existing) return existing;
      await noActiveJob(c, chapterId);
      await transition(c, chapterId, ch.status, 'TRANSLATION_QUEUED');
      const job = await enqueue(
        c,
        'TRANSLATE',
        { chapterId, novelId: ch.novel_id, previousStatus: ch.status },
        actorId,
        requestKey,
      );
      await audit(c, actorId, 'translation.queue', 'chapter', chapterId, { jobId: job.id });
      return job;
    });
  }
  async pronunciationRules(novelId?: string): Promise<PronunciationRule[]> {
    return pronunciationRules(this.pool, novelId);
  }
  async queueAudio(
    chapterId: string,
    settings: { voiceId: string; speed?: number },
    actorId: string,
    requestKey?: string,
  ): Promise<Job> {
    const v = ttsSettingsSchema.parse(settings);
    return this.transaction(async (c) => {
      const ch = await lockChapter(c, chapterId);
      const previous = await existingRequest(c, requestKey, 'GENERATE_AUDIO', chapterId);
      if (previous) return previous;
      const existing = (
        await c.query<Job>(
          `SELECT ${jobColumns} FROM jobs WHERE payload->>'chapterId'=$1 AND kind='GENERATE_AUDIO' AND status IN('QUEUED','CLAIMED','PROCESSING','UPLOADING','RETRY_WAIT') LIMIT 1`,
          [chapterId],
        )
      ).rows[0];
      if (existing) return existing;
      await noActiveJob(c, chapterId);
      if (!ch.approved_version_id)
        throw new DomainError(
          'TEXT_NOT_APPROVED',
          'Approve the current Vietnamese text first.',
          409,
        );
      const voice = (
        await c.query<Voice>(`SELECT ${voiceColumns} FROM voices WHERE id=$1 AND enabled=true`, [
          v.voiceId,
        ])
      ).rows[0];
      if (!voice) throw new DomainError('VOICE_NOT_FOUND', 'Choose an enabled voice.', 400);
      const approved = (
        await c.query<{ text: string }>('SELECT text FROM chapter_versions WHERE id=$1', [
          ch.approved_version_id,
        ])
      ).rows[0]!;
      const rules = await pronunciationRules(c, ch.novel_id);
      const parts = segmentText(approved.text);
      const settingsHash = hashText(
        JSON.stringify({ voiceId: v.voiceId, provider: voice.provider, speed: v.speed }),
      );
      for (let index = 0; index < parts.length; index++) {
        const source = parts[index]!;
        const tts = applyPronunciation(source, rules);
        await c.query(
          `INSERT INTO audio_segments(chapter_id,segment_index,source_text,tts_text,voice_id,provider,text_hash,settings_hash,settings,text_version_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(chapter_id,segment_index) DO UPDATE SET source_text=EXCLUDED.source_text,tts_text=EXCLUDED.tts_text,voice_id=EXCLUDED.voice_id,provider=EXCLUDED.provider,text_hash=EXCLUDED.text_hash,settings_hash=EXCLUDED.settings_hash,settings=EXCLUDED.settings,text_version_id=EXCLUDED.text_version_id,status=CASE WHEN audio_segments.text_hash=EXCLUDED.text_hash AND audio_segments.settings_hash=EXCLUDED.settings_hash THEN audio_segments.status ELSE 'PENDING' END,audio_path=CASE WHEN audio_segments.text_hash=EXCLUDED.text_hash AND audio_segments.settings_hash=EXCLUDED.settings_hash THEN audio_segments.audio_path ELSE NULL END,generation_version=CASE WHEN audio_segments.text_hash=EXCLUDED.text_hash AND audio_segments.settings_hash=EXCLUDED.settings_hash THEN audio_segments.generation_version ELSE audio_segments.generation_version+1 END,updated_at=now()`,
          [
            chapterId,
            index,
            source,
            tts,
            v.voiceId,
            voice.provider,
            hashText(tts),
            settingsHash,
            JSON.stringify({ speed: v.speed }),
            ch.approved_version_id,
          ],
        );
      }
      await c.query('DELETE FROM audio_segments WHERE chapter_id=$1 AND segment_index >= $2', [
        chapterId,
        parts.length,
      ]);
      await transition(c, chapterId, ch.status, 'TTS_QUEUED');
      await c.query(
        'UPDATE chapters SET audio_version=audio_version+1,active_audio_id=NULL WHERE id=$1',
        [chapterId],
      );
      const job = await enqueue(
        c,
        'GENERATE_AUDIO',
        {
          chapterId,
          novelId: ch.novel_id,
          voiceId: v.voiceId,
          speed: v.speed,
          previousStatus: 'TEXT_APPROVED',
          audioVersion: ch.audio_version + 1,
        },
        actorId,
        requestKey,
      );
      await audit(c, actorId, 'audio.queue', 'chapter', chapterId, {
        jobId: job.id,
        segments: parts.length,
      });
      return job;
    });
  }
  async queuePreview(
    input: { text: string; voiceId: string; speed?: number; novelId?: string },
    actorId: string,
  ): Promise<Job> {
    const v = previewSchema.parse(input);
    const voice = (
      await this.query<Voice>(`SELECT ${voiceColumns} FROM voices WHERE id=$1 AND enabled=true`, [
        v.voiceId,
      ])
    ).rows[0];
    if (!voice) throw new DomainError('VOICE_NOT_FOUND', 'Choose an enabled voice.');
    const rules = await this.pronunciationRules(v.novelId);
    const text = applyPronunciation(normalizeText(v.text), rules);
    return this.transaction(async (c) => {
      const job = await enqueue(
        c,
        'PREVIEW',
        { text, voiceId: v.voiceId, speed: v.speed, ...(v.novelId ? { novelId: v.novelId } : {}) },
        actorId,
      );
      await audit(c, actorId, 'preview.queue', 'job', job.id);
      return job;
    });
  }
  async regenerateSegment(
    segmentId: string,
    settings: { text?: string; voiceId?: string; speed?: number },
    actorId: string,
  ): Promise<Job> {
    return this.transaction(async (c) => {
      const segment = (
        await c.query<AudioSegment>(`SELECT ${segmentColumns} FROM audio_segments WHERE id=$1`, [
          segmentId,
        ])
      ).rows[0];
      if (!segment) throw new DomainError('NOT_FOUND', 'Audio segment not found', 404);
      const ch = await lockChapter(c, segment.chapterId);
      await noActiveJob(c, ch.id);
      if (!ch.approved_version_id)
        throw new DomainError(
          'TEXT_NOT_APPROVED',
          'Approve the current text before generating audio.',
          409,
        );
      if (segment.textVersionId !== ch.approved_version_id)
        throw new DomainError(
          'STALE_SEGMENTS',
          'Generate audio from the current approved text before regenerating a segment.',
          409,
        );
      if (settings.text !== undefined && settings.text !== segment.sourceText)
        throw new DomainError(
          'REAPPROVAL_REQUIRED',
          'Edit and approve chapter text before changing a segment source.',
          409,
        );
      const sourceText = segment.sourceText;
      if (sourceText.length > 2000)
        throw new DomainError('SEGMENT_TOO_LONG', 'A segment cannot exceed 2000 characters.');
      const v = ttsSettingsSchema.parse({
        voiceId: settings.voiceId ?? segment.voiceId,
        speed: settings.speed ?? segment.settings.speed ?? 1,
      });
      const voice = (
        await c.query<Voice>(`SELECT ${voiceColumns} FROM voices WHERE id=$1 AND enabled=true`, [
          v.voiceId,
        ])
      ).rows[0];
      if (!voice) throw new DomainError('VOICE_NOT_FOUND', 'Choose an enabled voice.');
      const text = applyPronunciation(sourceText, await pronunciationRules(c, ch.novel_id));
      await transition(c, ch.id, ch.status, 'TTS_QUEUED');
      await c.query(
        "UPDATE audio_segments SET source_text=$2,tts_text=$3,voice_id=$4,provider=$5,text_hash=$6,settings_hash=$7,settings=$8,status='PENDING',audio_path=NULL,generation_version=generation_version+1,updated_at=now() WHERE id=$1",
        [
          segmentId,
          sourceText,
          text,
          v.voiceId,
          voice.provider,
          hashText(text),
          hashText(
            JSON.stringify({ voiceId: v.voiceId, provider: voice.provider, speed: v.speed }),
          ),
          JSON.stringify({ speed: v.speed }),
        ],
      );
      await c.query(
        'UPDATE chapters SET audio_version=audio_version+1,active_audio_id=NULL WHERE id=$1',
        [ch.id],
      );
      const job = await enqueue(
        c,
        'REGENERATE_SEGMENT',
        {
          chapterId: ch.id,
          novelId: ch.novel_id,
          segmentId,
          voiceId: v.voiceId,
          speed: v.speed,
          previousStatus: 'TEXT_APPROVED',
          audioVersion: ch.audio_version + 1,
        },
        actorId,
      );
      await audit(c, actorId, 'segment.regenerate', 'chapter', ch.id, { segmentId, jobId: job.id });
      return job;
    });
  }
  async approveAudio(chapterId: string, actorId: string) {
    await this.transaction(async (c) => {
      const ch = await lockChapter(c, chapterId);
      await noActiveJob(c, chapterId);
      if (!ch.active_audio_id || !ch.approved_version_id)
        throw new DomainError(
          'AUDIO_REQUIRED',
          'Current audio and approved text are required.',
          409,
        );
      const incomplete = await c.query(
        "SELECT 1 FROM audio_segments WHERE chapter_id=$1 AND (status<>'READY' OR audio_path IS NULL OR duration_ms<=0 OR text_version_id IS DISTINCT FROM $2::uuid)",
        [chapterId, ch.approved_version_id],
      );
      if (incomplete.rowCount)
        throw new DomainError(
          'SEGMENTS_INCOMPLETE',
          'All segments must be ready before audio QC approval.',
          409,
        );
      await transition(c, chapterId, ch.status, 'READY_TO_PUBLISH');
      await c.query(
        "UPDATE audio_files SET qc_status='APPROVED',qc_actor_id=$2,qc_at=now() WHERE id=$1",
        [ch.active_audio_id, actorId],
      );
      await audit(c, actorId, 'audio.approve', 'chapter', chapterId);
    });
    return this.getStudio(chapterId);
  }
  async publish(chapterId: string, actorId: string) {
    await this.transaction(async (c) => {
      const ch = await lockChapter(c, chapterId);
      const novel = (
        await c.query<{ rights_status: string; takedown_status: string }>(
          'SELECT rights_status,takedown_status FROM novels WHERE id=$1 FOR UPDATE',
          [ch.novel_id],
        )
      ).rows[0]!;
      assertRights(novel.rights_status, novel.takedown_status);
      if (
        !ch.approved_version_id ||
        !ch.active_audio_id ||
        (
          await c.query(
            "SELECT 1 FROM audio_files WHERE id=$1 AND qc_status='APPROVED' AND version=$2",
            [ch.active_audio_id, ch.audio_version],
          )
        ).rowCount !== 1
      )
        throw new DomainError(
          'QC_REQUIRED',
          'Approve the current audio version before publication.',
          409,
        );
      await transition(c, chapterId, ch.status, 'PUBLISHED');
      await c.query('UPDATE chapters SET published_at=COALESCE(published_at,now()) WHERE id=$1', [
        chapterId,
      ]);
      await c.query('UPDATE novels SET updated_at=now() WHERE id=$1', [ch.novel_id]);
      await audit(c, actorId, 'chapter.publish', 'chapter', chapterId);
    });
    return this.getChapter(chapterId);
  }
}
