import {
  DomainError,
  novelSchema,
  chapterImportSchema,
  normalizeText,
  hashText,
  progressSchema,
  type CreateNovelInput,
  type Novel,
  type Chapter,
  type Studio,
  type AudioSegment,
  type Voice,
  type AudioFile,
  type ChapterVersion,
  type TranslationContext,
  type Progress,
} from '@ghien-audio/core';
import {
  BaseDatabase,
  audit,
  novelColumns,
  chapterColumns,
  segmentColumns,
  voiceColumns,
} from './base';
export class CatalogDatabase extends BaseDatabase {
  async listNovels(): Promise<Novel[]> {
    return (
      await this.query<Novel>(
        `SELECT ${novelColumns} FROM novels n ORDER BY n.updated_at DESC LIMIT 200`,
      )
    ).rows;
  }
  async createNovel(input: CreateNovelInput, actorId: string): Promise<Novel> {
    const v = novelSchema.parse(input);
    const id = await this.transaction(async (c) => {
      const row = (
        await c.query<{ id: string }>(
          `INSERT INTO novels(title,slug,alternative_title,author,source_language,description,cover_url,genres,tags,status,translation_style,rights_status,source,license_type,attribution,rights_notes,default_voice_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING id`,
          [
            v.title,
            v.slug,
            v.alternativeTitle,
            v.author,
            v.sourceLanguage,
            v.description,
            v.coverUrl,
            v.genres,
            v.tags,
            v.status,
            v.translationStyle,
            v.rightsStatus,
            v.source,
            v.licenseType,
            v.attribution,
            v.rightsNotes,
            v.defaultVoiceId ?? null,
          ],
        )
      ).rows[0]!;
      await audit(c, actorId, 'novel.create', 'novel', row.id);
      return row.id;
    });
    return this.getNovel(id);
  }
  async getNovel(id: string): Promise<Novel> {
    const novel = (
      await this.query<Novel>(
        `SELECT ${novelColumns} FROM novels n WHERE n.id::text=$1 OR n.slug=$1`,
        [id],
      )
    ).rows[0];
    if (!novel) throw new DomainError('NOT_FOUND', 'Novel not found', 404);
    return novel;
  }
  async listChapters(novelId: string): Promise<Chapter[]> {
    return (
      await this.query<Chapter>(
        `SELECT ${chapterColumns} FROM chapters c LEFT JOIN audio_files a ON a.id=c.active_audio_id WHERE c.novel_id=$1 ORDER BY c.number`,
        [novelId],
      )
    ).rows;
  }
  async importChapter(
    novelId: string,
    input: { number: number; title: string; rawText: string },
    actorId: string,
  ): Promise<Chapter> {
    const v = chapterImportSchema.parse(input);
    const id = await this.transaction(async (c) => {
      const novel = (
        await c.query<{ source_language: string }>(
          'SELECT source_language FROM novels WHERE id=$1',
          [novelId],
        )
      ).rows[0];
      if (!novel) throw new DomainError('NOT_FOUND', 'Novel not found', 404);
      const row = (
        await c.query<{ id: string }>(
          'INSERT INTO chapters(novel_id,number,title) VALUES($1,$2,$3) RETURNING id',
          [novelId, v.number, v.title],
        )
      ).rows[0]!;
      const normalized = normalizeText(v.rawText);
      await c.query(
        'INSERT INTO raw_chapters(chapter_id,source_text,normalized_text,text_hash,source_language) VALUES($1,$2,$3,$4,$5)',
        [row.id, v.rawText, normalized, hashText(normalized), novel.source_language],
      );
      await audit(c, actorId, 'chapter.import', 'chapter', row.id);
      return row.id;
    });
    return this.getChapter(id);
  }
  async getChapter(id: string): Promise<Chapter> {
    const row = (
      await this.query<Chapter>(
        `SELECT ${chapterColumns} FROM chapters c LEFT JOIN audio_files a ON a.id=c.active_audio_id WHERE c.id=$1`,
        [id],
      )
    ).rows[0];
    if (!row) throw new DomainError('NOT_FOUND', 'Chapter not found', 404);
    return row;
  }
  async listVoices(): Promise<Voice[]> {
    return (
      await this.query<Voice>(`SELECT ${voiceColumns} FROM voices WHERE enabled=true ORDER BY name`)
    ).rows;
  }
  async getStudio(id: string): Promise<Studio> {
    const chapter = await this.getChapter(id);
    const [novel, raw, versions, segments, voices, audio, approved] = await Promise.all([
      this.getNovel(chapter.novelId),
      this.query<{ source_text: string }>(
        'SELECT source_text FROM raw_chapters WHERE chapter_id=$1',
        [id],
      ),
      this.query<ChapterVersion>(
        'SELECT id,version,kind,text,created_at::text AS "createdAt" FROM chapter_versions WHERE chapter_id=$1 ORDER BY version DESC',
        [id],
      ),
      this.query<AudioSegment>(
        `SELECT ${segmentColumns} FROM audio_segments WHERE chapter_id=$1 ORDER BY segment_index`,
        [id],
      ),
      this.listVoices(),
      this.query<AudioFile>(
        'SELECT a.id,a.path,a.duration_ms AS "durationMs",a.bytes::float8 AS bytes,a.format,a.version,a.qc_status AS "qcStatus" FROM chapters c JOIN audio_files a ON a.id=c.active_audio_id WHERE c.id=$1',
        [id],
      ),
      this.query<{ text: string }>(
        'SELECT v.text FROM chapters c JOIN chapter_versions v ON v.id=c.approved_version_id WHERE c.id=$1',
        [id],
      ),
    ]);
    const translation = versions.rows.find((v) => v.kind === 'TRANSLATION');
    const edit = versions.rows.find((v) => v.kind === 'EDITED');
    return {
      novel,
      chapter,
      rawText: raw.rows[0]?.source_text ?? '',
      translationText: translation?.text ?? '',
      editedText: edit && edit.version > (translation?.version ?? 0) ? edit.text : '',
      approvedText: approved.rows[0]?.text ?? '',
      segments: segments.rows,
      voices,
      audio: audio.rows[0] ?? null,
      versions: versions.rows,
    };
  }
  async getAudioContext(chapterId: string): Promise<Studio> {
    return this.getStudio(chapterId);
  }
  async getTranslationContext(chapterId: string): Promise<TranslationContext> {
    const chapter = await this.getChapter(chapterId);
    const novel = await this.getNovel(chapter.novelId);
    const raw =
      (
        await this.query<{ normalized_text: string }>(
          'SELECT normalized_text FROM raw_chapters WHERE chapter_id=$1',
          [chapterId],
        )
      ).rows[0]?.normalized_text ?? '';
    const [prompts, glossary, entities, summaries] = await Promise.all([
      this.query<{ type: string; id: string; version: number; body: string }>(
        'SELECT p.type,v.id,v.version,v.body FROM prompts p JOIN prompt_versions v ON v.prompt_id=p.id AND v.version=p.active_version',
      ),
      this.query<{ sourceText: string; vietnameseText: string }>(
        'SELECT source_text AS "sourceText",vietnamese_text AS "vietnameseText" FROM glossary_terms WHERE novel_id=$1 AND position(lower(source_text) in lower($2))>0 ORDER BY length(source_text) DESC LIMIT 150',
        [novel.id, raw],
      ),
      this.query<TranslationContext['entities'][number]>(
        'SELECT source_text AS "sourceText",vietnamese_text AS "vietnameseText",entity_type AS "entityType",pronunciation FROM novel_entities WHERE novel_id=$1 AND position(lower(source_text) in lower($2))>0 LIMIT 150',
        [novel.id, raw],
      ),
      this.query<{ summary: string }>(
        'SELECT s.summary FROM chapter_summaries s JOIN chapters c ON c.id=s.chapter_id WHERE c.novel_id=$1 AND c.number<$2 ORDER BY c.number DESC LIMIT 3',
        [novel.id, chapter.number],
      ),
    ]);
    return {
      novel,
      chapter,
      rawText: raw,
      prompts: Object.fromEntries(
        prompts.rows.map((p) => [p.type, { id: p.id, version: p.version, body: p.body }]),
      ),
      glossary: glossary.rows,
      entities: entities.rows,
      recentSummaries: summaries.rows.map((s) => s.summary),
    };
  }
  async getPublicCatalog(search = ''): Promise<Novel[]> {
    return (
      await this.query<Novel>(
        `SELECT ${novelColumns} FROM novels n WHERE n.rights_status IN('OWNED','LICENSED','PUBLIC_DOMAIN') AND n.takedown_status='NONE' AND EXISTS(SELECT 1 FROM chapters c WHERE c.novel_id=n.id AND c.status='PUBLISHED') AND ($1='' OR n.search_vector @@ websearch_to_tsquery('simple',$1)) ORDER BY n.updated_at DESC LIMIT 100`,
        [search.trim().slice(0, 200)],
      )
    ).rows;
  }
  async getPublicNovel(id: string): Promise<{ novel: Novel; chapters: Chapter[] }> {
    const novel = (
      await this.query<Novel>(
        `SELECT ${novelColumns} FROM novels n WHERE (n.id::text=$1 OR n.slug=$1) AND n.rights_status IN('OWNED','LICENSED','PUBLIC_DOMAIN') AND n.takedown_status='NONE' AND EXISTS(SELECT 1 FROM chapters c WHERE c.novel_id=n.id AND c.status='PUBLISHED')`,
        [id],
      )
    ).rows[0];
    if (!novel) throw new DomainError('NOT_FOUND', 'Published novel not found', 404);
    const chapters = (
      await this.query<Chapter>(
        `SELECT ${chapterColumns} FROM chapters c JOIN audio_files a ON a.id=c.active_audio_id AND a.qc_status='APPROVED' WHERE c.novel_id=$1 AND c.status='PUBLISHED' ORDER BY c.number`,
        [novel.id],
      )
    ).rows;
    return { novel, chapters };
  }
  async saveProgress(
    listenerId: string,
    input: { novelId: string; chapterId: string; positionSeconds: number; durationSeconds: number },
  ): Promise<void> {
    const v = progressSchema.parse(input);
    await this.transaction(async (c) => {
      const row = (
        await c.query<{ duration: number }>(
          `SELECT a.duration_ms/1000.0 AS duration FROM chapters ch JOIN novels n ON n.id=ch.novel_id JOIN audio_files a ON a.id=ch.active_audio_id WHERE ch.id=$1 AND ch.novel_id=$2 AND ch.status='PUBLISHED' AND n.takedown_status='NONE' AND n.rights_status<>'UNKNOWN'`,
          [v.chapterId, v.novelId],
        )
      ).rows[0];
      if (!row) throw new DomainError('NOT_FOUND', 'Published chapter not found', 404);
      const duration = Number(row.duration);
      await c.query(
        'INSERT INTO playback_progress(listener_id,novel_id,chapter_id,position_seconds,duration_seconds) VALUES($1,$2,$3,$4,$5) ON CONFLICT(listener_id,novel_id) DO UPDATE SET chapter_id=EXCLUDED.chapter_id,position_seconds=EXCLUDED.position_seconds,duration_seconds=EXCLUDED.duration_seconds,updated_at=now()',
        [listenerId, v.novelId, v.chapterId, Math.min(v.positionSeconds, duration), duration],
      );
      await c.query(
        'INSERT INTO listening_history(listener_id,novel_id,chapter_id) VALUES($1,$2,$3) ON CONFLICT(listener_id,chapter_id) DO UPDATE SET listened_at=now()',
        [listenerId, v.novelId, v.chapterId],
      );
    });
  }
  async getLibrary(
    listenerId: string,
  ): Promise<{ progress: Progress[]; following: Novel[]; history: Chapter[] }> {
    const [progress, following, history] = await Promise.all([
      this.query<Progress>(
        `SELECT p.novel_id AS "novelId",p.chapter_id AS "chapterId",p.position_seconds AS "positionSeconds",p.duration_seconds AS "durationSeconds",p.updated_at::text AS "updatedAt" FROM playback_progress p JOIN chapters c ON c.id=p.chapter_id JOIN novels n ON n.id=p.novel_id WHERE listener_id=$1 AND c.status='PUBLISHED' AND n.takedown_status='NONE' AND n.rights_status<>'UNKNOWN' ORDER BY p.updated_at DESC LIMIT 100`,
        [listenerId],
      ),
      this.query<Novel>(
        `SELECT ${novelColumns} FROM novels n JOIN follows f ON f.novel_id=n.id WHERE f.listener_id=$1 AND n.takedown_status='NONE' AND n.rights_status<>'UNKNOWN' AND EXISTS(SELECT 1 FROM chapters c WHERE c.novel_id=n.id AND c.status='PUBLISHED') ORDER BY f.created_at DESC LIMIT 100`,
        [listenerId],
      ),
      this.query<Chapter>(
        `SELECT ${chapterColumns} FROM chapters c JOIN novels n ON n.id=c.novel_id JOIN listening_history h ON h.chapter_id=c.id LEFT JOIN audio_files a ON a.id=c.active_audio_id WHERE h.listener_id=$1 AND c.status='PUBLISHED' AND n.takedown_status='NONE' AND n.rights_status<>'UNKNOWN' ORDER BY h.listened_at DESC LIMIT 100`,
        [listenerId],
      ),
    ]);
    return { progress: progress.rows, following: following.rows, history: history.rows };
  }
  async toggleFollow(listenerId: string, novelId: string, following?: boolean): Promise<boolean> {
    await this.getPublicNovel(novelId);
    return this.transaction(async (c) => {
      await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
        `${listenerId}:${novelId}`,
      ]);
      const exists =
        (
          await c.query('SELECT 1 FROM follows WHERE listener_id=$1 AND novel_id=$2', [
            listenerId,
            novelId,
          ])
        ).rowCount !== 0;
      const desired = following ?? !exists;
      if (desired)
        await c.query(
          'INSERT INTO follows(listener_id,novel_id) VALUES($1,$2) ON CONFLICT DO NOTHING',
          [listenerId, novelId],
        );
      else
        await c.query('DELETE FROM follows WHERE listener_id=$1 AND novel_id=$2', [
          listenerId,
          novelId,
        ]);
      return desired;
    });
  }
}
