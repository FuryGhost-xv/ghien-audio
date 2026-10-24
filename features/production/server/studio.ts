import { z } from 'zod';
import { AuthError } from '../../accounts/server/auth';
import type { Account } from '../../accounts/types';
import { chapterManagement } from '../../admin/server/admin-chapters';
import { createWaveHeader, splitProductionText } from '../domain/text-chunks';
import type { ProductionProject, ProductionSummary, TranslationProvider } from '../types';
import { productionVoices } from '../types';
import { createVoicePcm, type AlibabaAiConfig } from './alibaba';
import {
  translateToVietnamese,
  type TranslationConfig,
} from './translation';

type ProductionAiConfig = AlibabaAiConfig & TranslationConfig;

type ProjectRow = {
  id: string; novel_id: string; novel_title: string; chapter_id: string; chapter_number: number;
  title: string; source_language: string; source_text: string; translated_text: string;
  voice: string; voice_instructions: string; status: ProductionProject['status']; audio_key: string;
  duration_seconds: number; last_error: string; created_at: string; updated_at: string;
  translated_chunks: number; total_chunks: number; voiced_parts: number; total_parts: number;
};

const idSchema = z.string().uuid();
const voices = new Set(productionVoices.map(item => item.id));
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

async function removeGeneratedAudio(db: D1Database, audio: R2Bucket, projectId: string, finalKey = '') {
  const rows = await db.prepare(
    "SELECT audio_key FROM production_audio_parts WHERE project_id=? AND audio_key<>''",
  ).bind(projectId).all<{ audio_key: string }>();
  const keys = rows.results.map(row => row.audio_key);
  if (finalKey) keys.push(finalKey);
  await Promise.all(keys.map(key => audio.delete(key)));
}

export async function listProduction(db: D1Database, projectId?: string) {
  if (projectId) return { project: await readProject(db, idSchema.parse(projectId)) };
  const rows = await db.prepare(
    `SELECT ${projectColumns} FROM production_projects p JOIN novels n ON n.id=p.novel_id ORDER BY p.updated_at DESC LIMIT 50`,
  ).all<ProjectRow>();
  const projects: ProductionSummary[] = rows.results.map(row => {
    const summary = { ...mapProject(row) } as Partial<ProductionProject>;
    delete summary.sourceText;
    delete summary.translatedText;
    delete summary.voiceInstructions;
    return summary as ProductionSummary;
  });
  return { projects };
}

async function createProject(db: D1Database, user: Account, raw: unknown) {
  const input = z.object({
    action: z.literal('create'), novelId: idSchema,
    chapterNumber: z.number().int().min(0).max(1_000_000),
    title: z.string().trim().min(1).max(300),
    sourceLanguage: z.string().trim().min(2).max(50),
    sourceText: z.string().trim().min(1).max(20_000),
  }).strict().parse(raw);
  const novel = await db.prepare('SELECT id FROM novels WHERE id=?').bind(input.novelId).first();
  if (!novel) throw new AuthError('Không tìm thấy truyện.', 404);
  const published = await db.prepare(
    "SELECT id FROM chapters WHERE novel_id=? AND CAST(json_extract(data,'$.number') AS INTEGER)=?",
  ).bind(input.novelId, input.chapterNumber).first();
  if (published) throw new AuthError('Số chương này đã tồn tại.', 409);
  const existing = await db.prepare(
    'SELECT id FROM production_projects WHERE novel_id=? AND chapter_number=?',
  ).bind(input.novelId, input.chapterNumber).first();
  if (existing) throw new AuthError('Số chương này đã có trong xưởng nội dung.', 409);

  const chunks = splitProductionText(input.sourceText, 6_000);
  const projectId = crypto.randomUUID();
  const chapterId = crypto.randomUUID();
  const now = new Date().toISOString();
  await db.batch([
    db.prepare(`INSERT INTO production_projects(
      id,novel_id,chapter_id,chapter_number,title,source_language,source_text,voice,created_by,created_at,updated_at
    ) VALUES(?,?,?,?,?,?,?,?,?,?,?)`).bind(
      projectId, input.novelId, chapterId, input.chapterNumber, input.title,
      input.sourceLanguage, input.sourceText, 'cosyvoice', user.id, now, now,
    ),
    ...chunks.map((chunk, position) => db.prepare(
      'INSERT INTO production_chunks(project_id,position,source_text) VALUES(?,?,?)',
    ).bind(projectId, position, chunk)),
    db.prepare(
      "INSERT INTO admin_audit(id,actor,action,target,details,created_at) VALUES(?,?,'production.create',?,?,?)",
    ).bind(
      crypto.randomUUID(), user.id, projectId,
      JSON.stringify({ novelId: input.novelId, chapterNumber: input.chapterNumber, chunks: chunks.length }), now,
    ),
  ]);
  return { project: await readProject(db, projectId), message: 'Đã tạo bản sản xuất. Bạn có thể bắt đầu dịch.' };
}

async function translateNext(
  db: D1Database,
  project: ProductionProject,
  projectId: string,
  provider: TranslationProvider,
  config: ProductionAiConfig,
) {
  if (project.status === 'PUBLISHED') throw new AuthError('Chương này đã được phát hành.', 409);
  if (project.translatedText) throw new AuthError('Bản dịch đã hoàn tất. Hãy biên tập rồi tạo audio.', 409);
  const chunk = await db.prepare(
    "SELECT position,source_text FROM production_chunks WHERE project_id=? AND status='PENDING' ORDER BY position LIMIT 1",
  ).bind(projectId).first<{ position: number; source_text: string }>();
  const now = new Date().toISOString();
  if (!chunk) {
    await db.prepare(`UPDATE production_projects SET
      translated_text=(SELECT GROUP_CONCAT(translated_text,char(10)||char(10)) FROM
        (SELECT translated_text FROM production_chunks WHERE project_id=? ORDER BY position)),
      status='TRANSLATED',last_error='',updated_at=? WHERE id=?`
    ).bind(projectId, now, projectId).run();
    return { project: await readProject(db, projectId), message: 'Đã dịch xong toàn bộ chương.', done: true };
  }
  try {
    const translated = await translateToVietnamese(
      config, provider, chunk.source_text, project.sourceLanguage,
    );
    await db.batch([
      db.prepare(`UPDATE production_chunks SET translated_text=?,status='DONE',attempts=MIN(attempts+1,3)
        WHERE project_id=? AND position=?`).bind(translated, projectId, chunk.position),
      db.prepare("UPDATE production_projects SET status='TRANSLATING',last_error='',updated_at=? WHERE id=?")
        .bind(now, projectId),
    ]);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Không thể dịch đoạn này.';
    await db.batch([
      db.prepare('UPDATE production_chunks SET attempts=MIN(attempts+1,3) WHERE project_id=? AND position=?')
        .bind(projectId, chunk.position),
      db.prepare("UPDATE production_projects SET status='FAILED',last_error=?,updated_at=? WHERE id=?")
        .bind(message, now, projectId),
    ]);
    throw error;
  }
  const remaining = await db.prepare(
    "SELECT COUNT(*) n FROM production_chunks WHERE project_id=? AND status='PENDING'",
  ).bind(projectId).first<{ n: number }>();
  return {
    project: await readProject(db, projectId),
    message: remaining?.n ? 'Đã dịch thêm một đoạn.' : 'Các đoạn đã dịch xong; bấm tiếp để ghép bản dịch.',
    done: false,
  };
}

async function prepareAudio(
  db: D1Database, audio: R2Bucket, project: ProductionProject, projectId: string, raw: unknown,
) {
  if (project.status === 'PUBLISHED') throw new AuthError('Chương này đã được phát hành.', 409);
  const input = z.object({
    action: z.literal('prepare_audio'), projectId: idSchema,
    translatedText: z.string().trim().min(1).max(30_000),
    voice: z.string(), voiceInstructions: z.string().trim().max(100),
  }).strict().parse(raw);
  if (!voices.has(input.voice as never)) throw new AuthError('Giọng đọc không hợp lệ.');
  const parts = splitProductionText(input.translatedText, 3_800);
  const stored = await db.prepare('SELECT audio_key FROM production_projects WHERE id=?')
    .bind(projectId).first<{ audio_key: string }>();
  await removeGeneratedAudio(db, audio, projectId, stored?.audio_key || '');
  const now = new Date().toISOString();
  await db.batch([
    db.prepare('DELETE FROM production_audio_parts WHERE project_id=?').bind(projectId),
    ...parts.map((text, position) => db.prepare(
      'INSERT INTO production_audio_parts(project_id,position,text) VALUES(?,?,?)',
    ).bind(projectId, position, text)),
    db.prepare(`UPDATE production_projects SET translated_text=?,voice=?,voice_instructions=?,
      status='VOICING',audio_key='',duration_seconds=0,last_error='',updated_at=? WHERE id=?`
    ).bind(input.translatedText, input.voice, input.voiceInstructions, now, projectId),
  ]);
  return { project: await readProject(db, projectId), message: `Đã chia bản dịch thành ${parts.length} đoạn để tạo giọng.` };
}

async function finalizeAudio(
  db: D1Database, audio: R2Bucket, user: Account, project: ProductionProject, projectId: string,
) {
  const rows = await db.prepare(`SELECT audio_key,byte_count FROM production_audio_parts
    WHERE project_id=? AND status='DONE' ORDER BY position`
  ).bind(projectId).all<{ audio_key: string; byte_count: number }>();
  if (!rows.results.length) throw new AuthError('Chưa có đoạn audio để ghép.', 409);
  const total = rows.results.reduce((sum, row) => sum + row.byte_count, 0);
  const key = `${project.novelId}/${project.chapterId}/${(crypto.randomUUID() + crypto.randomUUID()).replaceAll('-', '')}.wav`;
  const stream = new FixedLengthStream(total + 44);
  const writer = stream.writable.getWriter();
  const pump = async () => {
    try {
      await writer.write(createWaveHeader(total));
      for (const row of rows.results) {
        const object = await audio.get(row.audio_key);
        if (!object) throw new Error('Thiếu đoạn audio đã tạo.');
        const reader = object.body.getReader();
        try {
          while (true) {
            const value = await reader.read();
            if (value.done) break;
            await writer.write(value.value);
          }
        } finally {
          reader.releaseLock();
        }
      }
      await writer.close();
    } catch (error) {
      await writer.abort(error).catch(() => {});
      throw error;
    }
  };
  const now = new Date().toISOString();
  await Promise.all([
    pump(),
    audio.put(key, stream.readable, {
      httpMetadata: { contentType: 'audio/wav' },
      customMetadata: {
        uploadedBy: user.id, chapterId: project.chapterId, novelId: project.novelId,
        generatedBy: 'qwen-cosyvoice', generatedAt: now,
      },
    }),
  ]);
  const duration = Math.max(1, Math.round(total / 48_000));
  await db.batch([
    db.prepare(`UPDATE production_projects SET audio_key=?,duration_seconds=?,status='AUDIO_READY',
      last_error='',updated_at=? WHERE id=?`).bind(key, duration, now, projectId),
    db.prepare("UPDATE production_audio_parts SET audio_key='' WHERE project_id=?").bind(projectId),
  ]);
  await Promise.all(rows.results.map(row => audio.delete(row.audio_key)));
  return { project: await readProject(db, projectId), message: 'Đã ghép xong audio để nghe thử.', done: true };
}

async function voiceNext(
  db: D1Database, audio: R2Bucket, user: Account, project: ProductionProject,
  projectId: string, config: AlibabaAiConfig,
) {
  if (!['VOICING', 'FAILED'].includes(project.status)) {
    throw new AuthError('Hãy lưu bản dịch và chuẩn bị audio trước.', 409);
  }
  const part = await db.prepare(`SELECT position,text FROM production_audio_parts
    WHERE project_id=? AND status='PENDING' ORDER BY position LIMIT 1`
  ).bind(projectId).first<{ position: number; text: string }>();
  if (!part) return finalizeAudio(db, audio, user, project, projectId);
  const now = new Date().toISOString();
  try {
    const pcm = await createVoicePcm(config, part.text, project.voice, project.voiceInstructions);
    if (!pcm.byteLength || pcm.byteLength % 2) throw new AuthError('Dịch vụ AI trả về audio không hợp lệ.', 502);
    const key = `production/${projectId}/${String(part.position).padStart(4, '0')}.pcm`;
    await audio.put(key, pcm, {
      httpMetadata: { contentType: 'audio/L16' },
      customMetadata: { projectId, position: String(part.position) },
    });
    await db.batch([
      db.prepare(`UPDATE production_audio_parts SET audio_key=?,byte_count=?,status='DONE',
        attempts=MIN(attempts+1,3) WHERE project_id=? AND position=?`
      ).bind(key, pcm.byteLength, projectId, part.position),
      db.prepare("UPDATE production_projects SET status='VOICING',last_error='',updated_at=? WHERE id=?")
        .bind(now, projectId),
    ]);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Không thể tạo giọng cho đoạn này.';
    await db.batch([
      db.prepare('UPDATE production_audio_parts SET attempts=MIN(attempts+1,3) WHERE project_id=? AND position=?')
        .bind(projectId, part.position),
      db.prepare("UPDATE production_projects SET status='FAILED',last_error=?,updated_at=? WHERE id=?")
        .bind(message, now, projectId),
    ]);
    throw error;
  }
  return { project: await readProject(db, projectId), message: 'Đã tạo thêm một đoạn audio.', done: false };
}

async function publishProject(
  db: D1Database, audio: R2Bucket, user: Account, project: ProductionProject, projectId: string,
) {
  if (!project.audioReady || project.status !== 'AUDIO_READY') {
    throw new AuthError('Hãy tạo và nghe thử audio trước khi phát hành.', 409);
  }
  const novel = await db.prepare('SELECT revision FROM novels WHERE id=?')
    .bind(project.novelId).first<{ revision: number }>();
  if (!novel) throw new AuthError('Không tìm thấy truyện.', 404);
  const stored = await db.prepare('SELECT audio_key FROM production_projects WHERE id=?')
    .bind(projectId).first<{ audio_key: string }>();
  await chapterManagement(db, audio, user, project.novelId, 'POST', {
    id: project.chapterId, revision: novel.revision, number: project.chapterNumber,
    title: project.title, published: true, audioKey: stored!.audio_key,
    durationSeconds: project.durationSeconds,
  });
  await db.prepare("UPDATE production_projects SET status='PUBLISHED',updated_at=? WHERE id=?")
    .bind(new Date().toISOString(), projectId).run();
  return { project: await readProject(db, projectId), message: 'Đã phát hành chương lên website.' };
}

export async function productionAction(
  db: D1Database, audio: R2Bucket, user: Account, raw: unknown, config: ProductionAiConfig,
) {
  const base = z.object({ action: z.string(), projectId: idSchema.optional() }).passthrough().parse(raw);
  if (base.action === 'create') return createProject(db, user, raw);
  const projectId = idSchema.parse(base.projectId);
  const project = await readProject(db, projectId);
  if (base.action === 'translate_next') {
    const input = z.object({
      action: z.literal('translate_next'), projectId: idSchema,
      provider: z.enum(['groq', 'gemini']),
    }).strict().parse(raw);
    return translateNext(db, project, projectId, input.provider, config);
  }
  if (base.action === 'prepare_audio') return prepareAudio(db, audio, project, projectId, raw);
  if (base.action === 'voice_next') return voiceNext(db, audio, user, project, projectId, config);
  if (base.action === 'publish') return publishProject(db, audio, user, project, projectId);
  throw new AuthError('Thao tác sản xuất không hợp lệ.', 404);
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
