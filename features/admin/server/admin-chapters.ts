import type { Chapter } from '../../novels/types';
import type { AdminChapter } from '../types';
import { z } from 'zod';
import { AuthError, requireSameOrigin } from '../../accounts/server/auth';
import type { Account } from '../../accounts/types';


export const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
const uuid = z.string().uuid();
const audioKeySchema = z.string().regex(/^[a-f0-9-]+\/[a-f0-9-]+\/[a-f0-9]{64}\.(?:mp3|wav)$/);
const audioContentType=(key:string)=>key.endsWith('.wav')?'audio/wav':'audio/mpeg';
type ChapterRow = { id: string; novel_id: string; data: string; audio_key: string; revision: number; managed_by: string };
const asChapter = (row: ChapterRow): AdminChapter => ({ ...JSON.parse(row.data), audioKey: row.audio_key, audioUrl: row.audio_key ? '/api/admin/chapters/' + row.id + '/audio' : null, revision: row.revision, managedBy: row.managed_by });

// Run after changing chapters in the same D1 batch; track visible chapters separately from playable audio.
export function refreshNovelAudio(db: D1Database, novelId: string, updatedAt?: string, requirePreviousChange = false) {
  return db.prepare(`UPDATE novels SET data=json_set(data,
    '$.chapterCount',(SELECT COUNT(*) FROM chapters WHERE novel_id=? AND ((json_extract(data,'$.status')='PUBLISHED' AND audio_key<>'') OR json_extract(data,'$.status')='UPCOMING')),
    '$.audioChapterCount',(SELECT COUNT(*) FROM chapters WHERE novel_id=? AND json_extract(data,'$.status')='PUBLISHED' AND audio_key<>''),
    '$.totalDurationSeconds',(SELECT COALESCE(SUM(json_extract(data,'$.durationSeconds')),0) FROM chapters WHERE novel_id=? AND json_extract(data,'$.status')='PUBLISHED' AND audio_key<>''),
    '$.listeningCount',(SELECT COUNT(DISTINCT p.listener) FROM listening_completions p JOIN chapters c ON c.id=p.chapter_id WHERE c.novel_id=? AND json_extract(c.data,'$.status')='PUBLISHED'),
    '$.updatedAt',COALESCE(?,json_extract(data,'$.updatedAt'))),revision=revision+1
    WHERE id=? ${requirePreviousChange ? 'AND changes()=1' : ''}`).bind(novelId, novelId, novelId, novelId, updatedAt ?? null, novelId);
}

export async function chapterManagement(db: D1Database, audio: R2Bucket, user: Account, novelId: string, method: string, raw?: unknown) {
  uuid.parse(novelId);
  const row = await db.prepare('SELECT data,visible,revision FROM novels WHERE id=?').bind(novelId).first<{ data: string; visible: number; revision: number }>();
  if (!row) throw new AuthError('Không tìm thấy truyện.', 404);
  if (method === 'GET') {
    const rows = await db.prepare("SELECT * FROM chapters WHERE novel_id=? ORDER BY CAST(json_extract(data,'$.number') AS INTEGER),id").bind(novelId).all<ChapterRow>();
    return { novel: { ...JSON.parse(row.data), visible: Boolean(row.visible), revision: row.revision }, chapters: rows.results.map(asChapter) };
  }
  if (method !== 'POST') throw new AuthError('Phương thức không được hỗ trợ.', 405);
  const input = z.object({ id: uuid, revision: z.number().int().nonnegative(), number: z.number().int().min(0).max(1000000), title: z.string().trim().min(1).max(300), published: z.boolean(), audioKey: audioKeySchema.optional(), durationSeconds: z.number().finite().positive().max(86400).optional() }).strict().parse(raw);
  if (row.revision !== input.revision) throw new AuthError('Truyện vừa được thay đổi. Hãy tải lại danh sách chương trước khi lưu.', 409);
  const previous = await db.prepare('SELECT * FROM chapters WHERE id=?').bind(input.id).first<ChapterRow>();
  if (previous && previous.novel_id !== novelId) throw new AuthError('Chương không thuộc truyện này.', 409);
  const duplicate = await db.prepare("SELECT id FROM chapters WHERE novel_id=? AND CAST(json_extract(data,'$.number') AS INTEGER)=? AND id<>?").bind(novelId, input.number, input.id).first();
  if (duplicate) throw new AuthError('Số chương này đã tồn tại. Hãy chọn số khác.', 409);
  const old: Chapter | undefined = previous ? JSON.parse(previous.data) : undefined;
  const key = input.audioKey ?? previous?.audio_key ?? '';
  let duration = old?.durationSeconds ?? 0;
  if (input.audioKey && input.audioKey !== previous?.audio_key) {
    if (!input.audioKey.startsWith(novelId + '/' + input.id + '/')) throw new AuthError('Audio không thuộc chương này.');
    const object = await audio.head(input.audioKey);
    if (!object || object.customMetadata?.uploadedBy !== user.id || object.customMetadata?.chapterId !== input.id) throw new AuthError('Audio chưa được tải lên hoặc không thuộc phiên quản trị này.');
    if (!input.durationSeconds) throw new AuthError('Chưa đọc được thời lượng audio. Hãy chọn lại tệp MP3.');
    duration = input.durationSeconds;
  }
  if (input.published && (!key || duration <= 0)) throw new AuthError('Hãy tải audio lên trước khi xuất bản chương.');
  const now = new Date().toISOString();
  const data: Chapter = { id: input.id, novelId, number: input.number, title: input.title, status: input.published ? 'PUBLISHED' : 'DRAFT', durationSeconds: duration, publishedAt: input.published ? old?.publishedAt || now : null };
  let result;
  try {
    result = await db.batch([
      db.prepare(`INSERT INTO chapters(id,novel_id,data,audio_key,managed_by,revision)
        SELECT ?,?,?,?,'cloud',1 WHERE EXISTS(SELECT 1 FROM novels WHERE id=? AND revision=?)
        ON CONFLICT(id) DO UPDATE SET data=excluded.data,audio_key=excluded.audio_key,managed_by='cloud',revision=chapters.revision+1 WHERE chapters.novel_id=excluded.novel_id`).bind(input.id, novelId, JSON.stringify(data), key, novelId, input.revision),
      refreshNovelAudio(db, novelId, input.published ? now : undefined, true),
      db.prepare("INSERT INTO admin_audit(id,actor,action,target,details,created_at) SELECT ?,?,'chapter.save',?,?,? WHERE changes()=1").bind(crypto.randomUUID(), user.id, novelId, JSON.stringify({ chapterId: input.id, before: old ?? null, after: data }), now),
      db.prepare('SELECT data,visible,revision FROM novels WHERE id=?').bind(novelId),
    ]);
  } catch (error) {
    if (/UNIQUE constraint|chapters_novel_number/i.test(String(error))) throw new AuthError('Số chương vừa được sử dụng. Hãy tải lại danh sách.', 409);
    throw error;
  }
  if (!result[0].meta.changes) throw new AuthError('Truyện vừa được thay đổi. Hãy tải lại danh sách chương.', 409);
  const saved = result[3].results[0] as { data: string; visible: number; revision: number };
  return { novel: { ...JSON.parse(saved.data), visible: Boolean(saved.visible), revision: saved.revision }, message: input.published ? 'Đã xuất bản chương.' : 'Đã lưu bản nháp chương.' };
}

export async function uploadChapterAudio(db: D1Database, audio: R2Bucket, request: Request, user: Account, novelId: string, chapterId: string) {
  requireSameOrigin(request); uuid.parse(novelId); uuid.parse(chapterId);
  if (request.method !== 'PUT') throw new AuthError('Phương thức không được hỗ trợ.', 405);
  if (!await db.prepare('SELECT id FROM novels WHERE id=?').bind(novelId).first()) throw new AuthError('Không tìm thấy truyện.', 404);
  const existing = await db.prepare('SELECT novel_id FROM chapters WHERE id=?').bind(chapterId).first<{ novel_id: string }>();
  if (existing && existing.novel_id !== novelId) throw new AuthError('Chương không thuộc truyện này.', 409);
  const size = Number(request.headers.get('content-length'));
  if (!Number.isSafeInteger(size) || size < 4 || size > MAX_AUDIO_BYTES || !request.body) throw new AuthError('Chọn tệp MP3 dung lượng tối đa 50 MB.', 413);
  if (!['audio/mpeg', 'audio/mp3'].includes((request.headers.get('content-type') || '').split(';')[0])) throw new AuthError('Chỉ hỗ trợ tệp MP3.');
  const reader = request.body.getReader();
  const first: Uint8Array[] = []; let firstSize = 0;
  while (firstSize < 10) { const part = await reader.read(); if (part.done) break; first.push(part.value); firstSize += part.value.length; }
  const prefix = new Uint8Array(Math.min(firstSize, 10)); let offset = 0;
  for (const part of first) { const piece = part.subarray(0, prefix.length - offset); prefix.set(piece, offset); offset += piece.length; }
  const isMp3 = prefix[0] === 0x49 && prefix[1] === 0x44 && prefix[2] === 0x33 || prefix[0] === 0xff && (prefix[1] & 0xe0) === 0xe0 && (prefix[1] & 0x06) !== 0;
  if (!isMp3) { await reader.cancel(); throw new AuthError('Tệp không có định dạng MP3 hợp lệ.'); }
  const key = novelId + '/' + chapterId + '/' + (crypto.randomUUID() + crypto.randomUUID()).replaceAll('-', '') + '.mp3';
  const stream = new FixedLengthStream(size);
  const writer = stream.writable.getWriter();
  const pump = async () => { let total = 0; try { for (const part of first) { total += part.length; await writer.write(part); } while (true) { const part = await reader.read(); if (part.done) break; total += part.value.length; if (total > size || total > MAX_AUDIO_BYTES) throw new Error('Audio exceeds declared size'); await writer.write(part.value); } if (total !== size) throw new Error('Audio size mismatch'); await writer.close(); } catch (error) { await writer.abort(error).catch(() => {}); throw error; } finally { reader.releaseLock(); } };
  try { await Promise.all([pump(), audio.put(key, stream.readable, { httpMetadata: { contentType: 'audio/mpeg' }, customMetadata: { uploadedBy: user.id, chapterId, novelId, uploadedAt: new Date().toISOString() } })]); }
  catch { await audio.delete(key).catch(() => {}); throw new AuthError('Tải audio chưa hoàn tất. Hãy chọn lại tệp và thử lại.', 400); }
  return { audioKey: key, size, message: 'Đã tải audio lên. Lưu chương để áp dụng.' };
}

export async function readAdminChapterAudio(db: D1Database, audio: R2Bucket, request: Request, chapterId: string) {
  uuid.parse(chapterId);
  const row = await db.prepare('SELECT audio_key FROM chapters WHERE id=?').bind(chapterId).first<{ audio_key: string }>();
  if (!row?.audio_key) throw new AuthError('Chương chưa có audio.', 404);
  const object = request.method === 'HEAD' ? await audio.head(row.audio_key) : await audio.get(row.audio_key, { range: request.headers });
  if (!object) throw new AuthError('Không tìm thấy audio.', 404);
  const headers = new Headers({ 'Content-Type': audioContentType(row.audio_key), 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  let status = 200, size = object.size;
  const range = 'range' in object ? object.range : undefined;
  if (range && 'offset' in range && range.offset !== undefined) { size = range.length ?? object.size - range.offset; headers.set('Content-Range', `bytes ${range.offset}-${range.offset + size - 1}/${object.size}`); status = 206; }
  headers.set('Content-Length', String(size));
  return new Response('body' in object ? (object as R2ObjectBody).body : null, { status, headers });
}
