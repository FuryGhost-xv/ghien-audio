import pg, { type PoolClient, type QueryResultRow } from 'pg';
import { DomainError, assertTransition, type ChapterStatus } from '@ghien-audio/core';
export type Client = Pick<PoolClient, 'query'>;
export class BaseDatabase {
  readonly pool: pg.Pool;
  constructor(connection: string | pg.Pool) {
    this.pool =
      typeof connection === 'string'
        ? new pg.Pool({ connectionString: connection, max: 10 })
        : connection;
  }
  query<T extends QueryResultRow = QueryResultRow>(sql: string, values: unknown[] = []) {
    return this.pool.query<T>(sql, values);
  }
  async transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
  close() {
    return this.pool.end();
  }
}
export async function audit(
  client: Client,
  actorId: string,
  action: string,
  entityType: string,
  entityId: string,
  data: unknown = {},
) {
  await client.query(
    'INSERT INTO audit_logs(actor_id,action,entity_type,entity_id,data) VALUES($1,$2,$3,$4,$5)',
    [actorId, action, entityType, entityId, JSON.stringify(data)],
  );
}
export async function lockChapter(client: Client, id: string) {
  const row = (
    await client.query<{
      id: string;
      novel_id: string;
      status: ChapterStatus;
      approved_version_id: string | null;
      active_audio_id: string | null;
      audio_version: number;
    }>('SELECT * FROM chapters WHERE id=$1 FOR UPDATE', [id])
  ).rows[0];
  if (!row) throw new DomainError('NOT_FOUND', 'Chapter not found', 404);
  return row;
}
export async function transition(
  client: Client,
  id: string,
  from: ChapterStatus,
  to: ChapterStatus,
) {
  assertTransition(from, to);
  await client.query('UPDATE chapters SET status=$2,updated_at=now() WHERE id=$1', [id, to]);
}
export async function addVersion(
  client: Client,
  chapterId: string,
  kind: string,
  text: string,
  actorId: string | null,
) {
  return (
    await client.query<{ id: string }>(
      'INSERT INTO chapter_versions(chapter_id,version,kind,text,actor_id) SELECT $1,COALESCE(MAX(version),0)+1,$2,$3,$4 FROM chapter_versions WHERE chapter_id=$1 RETURNING id',
      [chapterId, kind, text, actorId],
    )
  ).rows[0]!.id;
}
export const novelColumns = `n.id,n.slug,n.title,n.alternative_title AS "alternativeTitle",n.author,n.source_language AS "sourceLanguage",n.description,n.cover_url AS "coverUrl",n.genres,n.tags,n.status,n.default_voice_id AS "defaultVoiceId",n.translation_style AS "translationStyle",n.rights_status AS "rightsStatus",n.source,n.license_type AS "licenseType",n.attribution,n.rights_notes AS "rightsNotes",n.takedown_status AS "takedownStatus",n.created_at::text AS "createdAt",n.updated_at::text AS "updatedAt",(SELECT count(*)::int FROM chapters c WHERE c.novel_id=n.id AND c.status='PUBLISHED') AS "chapterCount",(SELECT COALESCE(sum(a.duration_ms)/1000.0,0)::float8 FROM chapters c JOIN audio_files a ON a.id=c.active_audio_id WHERE c.novel_id=n.id AND c.status='PUBLISHED') AS "totalDurationSeconds",(SELECT count(*)::int FROM listening_history h WHERE h.novel_id=n.id) AS "listeningCount",(SELECT count(*)::int FROM follows f WHERE f.novel_id=n.id) AS followers`;
export const chapterColumns = `c.id,c.novel_id AS "novelId",c.number,c.title,c.status,COALESCE(a.duration_ms/1000.0,0)::float8 AS "durationSeconds",a.path AS "audioPath",c.published_at::text AS "publishedAt",c.created_at::text AS "createdAt"`;
export const segmentColumns = `id,chapter_id AS "chapterId",segment_index AS index,source_text AS "sourceText",tts_text AS "ttsText",voice_id AS "voiceId",provider,audio_path AS "audioPath",duration_ms AS "durationMs",status,generation_version AS "generationVersion",text_hash AS "textHash",settings_hash AS "settingsHash",settings,text_version_id AS "textVersionId"`;
export const voiceColumns = `id,name,provider,provider_voice_id AS "providerVoiceId",language,description,default_speed AS "defaultSpeed",enabled`;
export const jobColumns = `id,kind,status,payload,attempts,max_attempts AS "maxAttempts",progress,result,error,lease_token AS "leaseToken",worker_id AS "workerId",created_at::text AS "createdAt"`;
