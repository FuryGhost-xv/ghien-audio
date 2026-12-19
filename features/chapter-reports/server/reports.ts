import { z } from 'zod';
import { requireUser } from '../../accounts/server/require-user';
import { AuthError } from '../../accounts/server/auth-error';
import type { ReportPage } from '../types';
import { auditChange } from '../../../server/admin-audit';

const chapterId = z.string().uuid();
const submission = z.object({
  chapterId,
  reason: z.enum(['NO_SOUND', 'WRONG_AUDIO', 'CUT_AUDIO', 'VOICE', 'OTHER']),
  details: z.string().trim().max(500, 'Mô tả tối đa 500 ký tự.').default(''),
}).strict();

export async function submitChapterReport(db: D1Database, request: Request, raw?: unknown) {
  if (request.method !== 'POST') throw new AuthError('Phương thức không được hỗ trợ.', 405);
  const user = await requireUser(db, request);
  const input = submission.parse(raw);
  const visible = await db.prepare("SELECT c.id FROM chapters c JOIN novels n ON n.id=c.novel_id WHERE c.id=? AND n.visible=1 AND ((json_extract(c.data,'$.status')='PUBLISHED' AND c.audio_key<>'') OR json_extract(c.data,'$.status')='UPCOMING')").bind(input.chapterId).first();
  if (!visible) throw new AuthError('Không tìm thấy chương này.', 404);
  // One atomic statement chooses a free slot. The PK + CHECK enforce the limit,
  // including parallel submissions. Resolved reports keep their slots forever.
  await db.prepare(
    'INSERT INTO chapter_reports(chapter_id,slot,reporter_id,reason,details,created_at) ' +
    'SELECT ?,slots.slot,?,?,?,? FROM (SELECT 1 AS slot UNION ALL SELECT 2 UNION ALL SELECT 3) slots ' +
    'WHERE NOT EXISTS(SELECT 1 FROM chapter_reports r WHERE r.chapter_id=? AND r.slot=slots.slot) ' +
    'ORDER BY slots.slot LIMIT 1 ON CONFLICT(chapter_id,slot) DO NOTHING'
  ).bind(input.chapterId, user.id, input.reason, input.details, new Date().toISOString(), input.chapterId).run();
  // Never disclose whether a slot was saved; do not write a second notification/log.
  return { message: 'Đã gửi báo lỗi thành công. Cảm ơn bạn đã phản hồi!' };
}

/** Called only after admin authentication and same-origin validation. */
export async function adminChapterReports(db: D1Database, request: Request, raw?: unknown, actor?: string): Promise<ReportPage | {message: string}> {
  if (request.method === 'POST') {
    const input = z.object({chapterId, slot: z.number().int().min(1).max(3), resolved: z.boolean()}).strict().parse(raw);
    const now = new Date().toISOString();
    const update = db.prepare('UPDATE chapter_reports SET resolved_at=? WHERE chapter_id=? AND slot=?')
      .bind(input.resolved ? now : null, input.chapterId, input.slot);
    const result = actor ? (await db.batch([
      update,
      auditChange(db, actor, input.resolved ? 'report.resolve' : 'report.reopen', input.chapterId,
        { after: { resolved: input.resolved, slot: input.slot } }, now, request),
    ]))[0] : await update.run();
    if (!result.meta.changes) throw new AuthError('Không tìm thấy báo lỗi.', 404);
    return {message: input.resolved ? 'Đã đánh dấu xử lý.' : 'Đã mở lại báo lỗi.'};
  }
  if (request.method !== 'GET') throw new AuthError('Phương thức không được hỗ trợ.',405);
  const url = new URL(request.url);
  const status = z.enum(['pending','resolved']).parse(url.searchParams.get('status') || 'pending');
  const requestedPage = z.coerce.number().int().min(1).max(100000).parse(url.searchParams.get('page') || 1);
  const filter = status === 'pending' ? 'resolved_at IS NULL' : 'resolved_at IS NOT NULL';
  const count = await db.prepare('SELECT COUNT(*) AS total FROM chapter_reports WHERE '+filter).first<{total:number}>();
  const pendingCount = status === 'pending' ? count : await db.prepare('SELECT COUNT(*) AS total FROM chapter_reports WHERE resolved_at IS NULL').first<{total:number}>();
  const total = count?.total || 0, pages = Math.max(1,Math.ceil(total/20)), page = Math.min(requestedPage,pages);
  const rows = await db.prepare(
    'SELECT r.chapter_id AS chapterId,r.slot,r.reason,r.details,r.created_at AS createdAt,r.resolved_at AS resolvedAt,u.name AS reporter,' +
    "c.novel_id AS novelId,json_extract(n.data,'$.title') AS novelTitle,json_extract(c.data,'$.number') AS chapterNumber,json_extract(c.data,'$.title') AS chapterTitle " +
    'FROM chapter_reports r JOIN chapters c ON c.id=r.chapter_id JOIN novels n ON n.id=c.novel_id LEFT JOIN users u ON u.id=r.reporter_id '+
    'WHERE r.'+filter+' ORDER BY r.created_at DESC,r.chapter_id,r.slot LIMIT 20 OFFSET ?'
  ).bind((page-1)*20).all<ReportPage['items'][number]>();
  return {items:rows.results,total,pending:pendingCount?.total||0,page,pages};
}
