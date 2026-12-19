import { z } from 'zod';
import { AuthError } from '../../accounts/server/auth';
import type { ProductionProject, ProductionSummary } from '../types';

type ProjectRow = {
  id: string; novel_id: string; novel_title: string; chapter_id: string; chapter_number: number;
  title: string; source_language: string; source_text: string; translated_text: string;
  voice: string; voice_instructions: string; status: ProductionProject['status']; audio_key: string;
  duration_seconds: number; last_error: string; created_at: string; updated_at: string;
  translated_chunks: number; total_chunks: number; voiced_parts: number; total_parts: number;
};

const idSchema = z.string().uuid();
const projectColumns = `p.id,p.novel_id,json_extract(n.data,'$.title') novel_title,
  p.chapter_id,p.chapter_number,p.title,p.source_language,p.source_text,p.translated_text,
  p.voice,p.voice_instructions,p.status,p.audio_key,p.duration_seconds,p.last_error,p.created_at,p.updated_at,
  (SELECT COUNT(*) FROM production_chunks c WHERE c.project_id=p.id AND c.status='DONE') translated_chunks,
  (SELECT COUNT(*) FROM production_chunks c WHERE c.project_id=p.id) total_chunks,
  (SELECT COUNT(*) FROM production_audio_parts a WHERE a.project_id=p.id AND a.status='DONE') voiced_parts,
  (SELECT COUNT(*) FROM production_audio_parts a WHERE a.project_id=p.id) total_parts`;

function mapProject(row: ProjectRow): ProductionProject {
  return {
    id: row.id, novelId: row.novel_id, novelTitle: row.novel_title, chapterId: row.chapter_id,
    chapterNumber: row.chapter_number, title: row.title, sourceLanguage: row.source_language,
    sourceText: row.source_text, translatedText: row.translated_text, voice: row.voice,
    voiceInstructions: row.voice_instructions, status: row.status, audioReady: Boolean(row.audio_key),
    durationSeconds: row.duration_seconds, translatedChunks: row.translated_chunks,
    totalChunks: row.total_chunks, voicedParts: row.voiced_parts, totalParts: row.total_parts,
    lastError: row.last_error, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

async function readProject(db: D1Database, projectId: string) {
  const row = await db.prepare(
    `SELECT ${projectColumns} FROM production_projects p JOIN novels n ON n.id=p.novel_id WHERE p.id=?`,
  ).bind(projectId).first<ProjectRow>();
  if (!row) throw new AuthError('Không tìm thấy bản sản xuất.', 404);
  return mapProject(row);
}

export async function listProduction(db: D1Database, projectId?: string) {
  if (projectId) return { project: await readProject(db, idSchema.parse(projectId)) };
  const rows = await db.prepare(
    `SELECT ${projectColumns} FROM production_projects p JOIN novels n ON n.id=p.novel_id WHERE p.audio_key<>'' ORDER BY p.updated_at DESC LIMIT 50`,
  ).all<ProjectRow>();
  const projects: ProductionSummary[] = rows.results.map(row => {
    const summary = { ...mapProject(row) } as Partial<ProductionProject>;
    delete summary.sourceText;
    delete summary.translatedText;
    delete summary.voiceInstructions;
    return summary as ProductionSummary;
  });
  return { legacyProjects: projects };
}

export async function readProductionAudio(
  db: D1Database, audio: R2Bucket, request: Request, projectId: string,
) {
  const project = await readProject(db, idSchema.parse(projectId));
  if (!project.audioReady) throw new AuthError('Audio chưa sẵn sàng.', 404);
  const row = await db.prepare('SELECT audio_key FROM production_projects WHERE id=?')
    .bind(projectId).first<{ audio_key: string }>();
  const object = request.method === 'HEAD'
    ? await audio.head(row!.audio_key)
    : await audio.get(row!.audio_key, { range: request.headers });
  if (!object) throw new AuthError('Không tìm thấy audio.', 404);
  const headers = new Headers({
    'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-store',
  });
  let status = 200;
  let size = object.size;
  const range = 'range' in object ? object.range : undefined;
  if (range && 'offset' in range && range.offset !== undefined) {
    size = range.length ?? object.size - range.offset;
    headers.set('Content-Range', `bytes ${range.offset}-${range.offset + size - 1}/${object.size}`);
    status = 206;
  }
  headers.set('Content-Length', String(size));
  return new Response('body' in object ? (object as R2ObjectBody).body : null, { status, headers });
}
