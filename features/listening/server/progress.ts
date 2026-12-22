import { z } from 'zod';
import { HttpError, id } from '../../../server/http';
import { chapter, novel } from '../../novels/server/serialization';
import { PROGRESS_HISTORY_LIMIT, type ListeningRun, type Progress } from '../types';

const seconds = z.number().finite().min(0).max(86401);
const progressInput = z.object({
  chapterId: id,
  audioKey: z.string().min(1).max(300),
  positionSeconds: seconds,
  durationSeconds: seconds,
  updatedAt: z.string().datetime(),
  allowCreate: z.boolean(),
  listeningRun: z.object({
    id, seconds: z.number().finite().min(0).max(86401), playedThrough: seconds, sent: z.boolean(),
  }).strict().optional(),
}).strict();
const changeInput = z.discriminatedUnion('action', [
  z.object({ action: z.literal('save'), accountId: id, entries: z.array(progressInput).min(1).max(PROGRESS_HISTORY_LIMIT) }).strict(),
  z.object({ action: z.literal('remove'), accountId: id, chapterId: id }).strict(),
]);

type ProgressRow = {
  novel_data: string;
  chapter_data: string;
  audio_key: string;
  saved_audio_key: string;
  position_seconds: number;
  duration_seconds: number;
  updated_at: string;
  listening_run: string | null;
  counted: number;
};

export async function readListeningProgress(db: D1Database, userId: string): Promise<Progress[]> {
  const rows = await db.prepare(`
    SELECT n.data AS novel_data, c.data AS chapter_data, c.audio_key,
           p.audio_key AS saved_audio_key, p.position_seconds, p.duration_seconds,
           p.updated_at, p.listening_run, (l.playback_id IS NOT NULL) AS counted
    FROM listening_progress p
    JOIN chapters c ON c.id = p.chapter_id
    JOIN novels n ON n.id = c.novel_id
    LEFT JOIN listening_completions l ON l.playback_id = json_extract(p.listening_run, '$.id') AND l.playback_id <> ''
    WHERE p.user_id = ? AND n.status = 1 AND c.audio_key <> ''
      AND json_extract(c.data, '$.status') = 'PUBLISHED'
    ORDER BY p.updated_at DESC, p.chapter_id LIMIT ?
  `).bind(userId, PROGRESS_HISTORY_LIMIT).all<ProgressRow>();

  return rows.results.flatMap(row => {
    const story = novel({ data: row.novel_data });
    const episode = chapter({ data: row.chapter_data, audio_key: row.audio_key }, story.voiceName ?? '');
    const voice = episode.voices?.find(voice => voice.audioUrl === '/api/media/' + row.saved_audio_key);
    if (!voice) return [];
    const run = row.listening_run ? JSON.parse(row.listening_run) as ListeningRun : undefined;
    return [{
      novel: story,
      chapter: { ...episode, audioUrl: voice.audioUrl, voiceName: voice.name, durationSeconds: voice.durationSeconds },
      positionSeconds: row.position_seconds,
      durationSeconds: row.duration_seconds,
      updatedAt: row.updated_at,
      listeningRun: run && { ...run, sent: Boolean(row.counted) },
    }];
  });
}

export async function changeListeningProgress(db: D1Database, userId: string, raw: unknown) {
  const input = changeInput.parse(raw);
  if (input.accountId !== userId) throw new HttpError('Phiên đăng nhập đã thay đổi.', 403);
  if (input.action === 'remove') {
    await db.prepare('DELETE FROM listening_progress WHERE user_id = ? AND chapter_id = ?')
      .bind(userId, input.chapterId).run();
    return { ok: true };
  }

  const now = Date.now();
  const save = db.prepare(`
    INSERT INTO listening_progress (user_id, chapter_id, audio_key, position_seconds, duration_seconds, updated_at, listening_run)
    SELECT ?, c.id, ?, ?, ?, ?, ?
    FROM chapters c JOIN novels n ON n.id = c.novel_id
    WHERE c.id = ? AND n.status = 1 AND c.audio_key <> ''
      AND json_extract(c.data, '$.status') = 'PUBLISHED'
      AND (c.audio_key = ? OR EXISTS (
        SELECT 1 FROM json_each(c.data, '$.extraVoices') v WHERE json_extract(v.value, '$.audioKey') = ?
      ))
      AND (? OR EXISTS (SELECT 1 FROM listening_progress p WHERE p.user_id = ? AND p.chapter_id = c.id))
    ON CONFLICT(user_id, chapter_id) DO UPDATE SET
      audio_key = excluded.audio_key, position_seconds = excluded.position_seconds,
      duration_seconds = excluded.duration_seconds, updated_at = excluded.updated_at,
      listening_run = excluded.listening_run
    WHERE excluded.updated_at > listening_progress.updated_at
  `);
  await db.batch([
    ...input.entries.map(entry => save.bind(
      userId, entry.audioKey, Math.min(entry.positionSeconds, entry.durationSeconds), entry.durationSeconds,
      new Date(Math.min(Date.parse(entry.updatedAt), now)).toISOString(),
      entry.listeningRun ? JSON.stringify(entry.listeningRun) : null,
      entry.chapterId, entry.audioKey, entry.audioKey, Number(entry.allowCreate), userId,
    )),
    db.prepare(`
      DELETE FROM listening_progress WHERE user_id = ? AND chapter_id IN (
        SELECT chapter_id FROM listening_progress WHERE user_id = ?
        ORDER BY updated_at DESC, chapter_id LIMIT -1 OFFSET ?
      )
    `).bind(userId, userId, PROGRESS_HISTORY_LIMIT),
  ]);
  return { ok: true };
}
