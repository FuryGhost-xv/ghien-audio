import { z } from 'zod';
import { roleLabels } from '../../accounts/types';
import { AuthError } from '../../accounts/server/auth-error';
import { auditActions, auditObjects, type AuditItem, type AuditPage } from '../audit-types';

const pageSize = 25;
const actionCodes = Object.keys(auditActions) as (keyof typeof auditActions)[];
const objectCodes = Object.keys(auditObjects);
const fields = {
  title: 'Tên', author: 'Tác giả', alternativeTitle: 'Tên khác', sourceLanguage: 'Ngôn ngữ nguồn',
  status: 'Trạng thái', audioReleaseStatus: 'Tiến độ phát hành', genres: 'Thể loại', tags: 'Từ khóa',
  description: 'Giới thiệu', visible: 'Hiển thị', trashed: 'Trong thùng rác', updatedAt: 'Ngày cập nhật',
  number: 'Số chương', durationSeconds: 'Thời lượng (giây)', publishedAt: 'Ngày phát hành',
  voiceName: 'Giọng đọc', extraVoices: 'Giọng bổ sung', audio: 'Tệp audio chính',
  mode: 'Cách sắp xếp', ids: 'Thứ tự truyện', phone: 'Số điện thoại', zaloUrl: 'Liên kết Zalo',
  resolved: 'Đã xử lý', slot: 'Vị trí báo lỗi',
};
const labels: Record<string, string> = {
  ...roleLabels, ONGOING: 'Đang cập nhật', COMPLETED: 'Trọn bộ', PAUSED: 'Tạm dừng',
  DRAFT: 'Bản nháp', UPCOMING: 'Sắp ra mắt', PUBLISHED: 'Đã phát hành', UPDATING: 'Đang phát hành',
  auto: 'Tự động', priority: 'Ưu tiên', manual: 'Thủ công',
};
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function display(value: unknown, field: string): string {
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Có' : 'Không';
  if (Array.isArray(value)) {
    if (field === 'extraVoices') return value.map(voice => {
      const { name, audioKey } = record(voice);
      return display(name, 'voiceName') + ' (' + display(audioKey, 'audio') + ')';
    }).join(', ') || '—';
    return value.filter(item => typeof item === 'string').join(', ') || '—';
  }
  if (typeof value === 'string') {
    if (field === 'audio' || field === 'image') return value.split('/').pop() || '—';
    if (['status', 'audioReleaseStatus', 'role', 'mode'].includes(field) && Object.hasOwn(labels, value)) return labels[value];
    return value;
  }
  return typeof value === 'number' ? String(value) : '—';
}
function dateRange(day: string) {
  const start = new Date(day + 'T00:00:00+07:00');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(+start)
    || new Date(+start + 7 * 3600000).toISOString().slice(0, 10) !== day) {
    throw new AuthError('Ngày lọc không hợp lệ.');
  }
  return [start.toISOString(), new Date(+start + 86400000).toISOString()];
}

const detailsJson = "CASE WHEN json_valid(a.details) THEN a.details ELSE '{}' END";
const actor = "COALESCE(a.actor_name,u.name,CASE WHEN a.actor='publisher' THEN 'Hệ thống đồng bộ' ELSE a.actor END)";
const title = `COALESCE(CASE WHEN a.action LIKE 'novel.%' THEN json_extract(${detailsJson},'$.after.title') END,json_extract(n.data,'$.title'))`;
const chapterTitle = `COALESCE(CASE WHEN a.action='chapter.save' THEN json_extract(${detailsJson},'$.after.title') END,json_extract(c.data,'$.title'))`;
const from = `FROM admin_audit a
  LEFT JOIN users u ON u.id=a.actor AND a.actor_name IS NULL
  LEFT JOIN users t ON t.id=a.target AND a.action LIKE 'admin.%'
  LEFT JOIN chapters c ON c.id=a.target AND a.action IN ('report.resolve','report.reopen')
  LEFT JOIN novels n ON n.id=COALESCE(c.novel_id,a.target)
    AND (a.action LIKE 'novel.%' OR a.action='chapter.save' OR c.id IS NOT NULL)`;

type Row = {
  id: string; actor: string; action: string; target: string; details: string;
  time: string; ip: string | null; novelId: string | null; novelTitle: string | null;
  chapterNumber: number | null; chapterTitle: string | null; targetName: string | null;
};
function asItem(row: Row): AuditItem {
  const definition = Object.hasOwn(auditActions, row.action) ? auditActions[row.action as keyof typeof auditActions] : null;
  const object = definition?.object ?? 'other';
  let details: Record<string, unknown> = {};
  try { details = record(JSON.parse(row.details)); } catch { /* Legacy row without valid details. */ }
  const before = record(details.before);
  const after = Object.hasOwn(details, 'after') ? record(details.after) : details;
  const changes: AuditItem['changes'] = [];
  for (const [field, label] of Object.entries(fields)) {
    if (!Object.hasOwn(before, field) && !Object.hasOwn(after, field)) continue;
    if (Object.hasOwn(details, 'before') && JSON.stringify(before[field]) === JSON.stringify(after[field])) continue;
    changes.push({
      label,
      before: details.before != null ? display(before[field], field) : undefined,
      after: display(after[field], field),
    });
  }
  if ((object === 'account' || row.action === 'novel.cover' || row.action === 'novel.background') && Object.hasOwn(details, 'after')) {
    const isAccount = object === 'account';
    const label = isAccount ? 'Vai trò' : row.action === 'novel.cover' ? 'Ảnh đại diện' : 'Ảnh bìa';
    const field = isAccount ? 'role' : 'image';
    changes.push({ label, before: display(details.before, field), after: display(details.after, field) });
  }
  const number = typeof after.number === 'number' ? after.number : row.chapterNumber;
  const chapter = [number == null ? null : 'Chương ' + number, row.chapterTitle].filter(Boolean).join(' · ');
  const reference = row.targetName || [row.novelTitle, chapter].filter(Boolean).join(' / ')
    || (row.target === 'home_recent' ? 'Truyện mới cập nhật' : row.target === 'contact_links' ? 'Liên hệ' : row.target);
  const targetId = typeof details.chapterId === 'string' ? details.chapterId : row.target;
  const action = definition?.label ?? row.action;
  return {
    id: row.id, actor: row.actor, time: row.time, object, targetId, reference, novelId: row.novelId, ip: row.ip, changes,
    action: row.action === 'chapter.save' && Object.hasOwn(details, 'before')
      ? details.before === null ? 'Thêm chương' : 'Sửa chương' : action,
  };
}

export async function readAdminAudit(db: D1Database, request: Request): Promise<AuditPage> {
  const params = new URL(request.url).searchParams;
  const q = (params.get('q') ?? '').trim().slice(0, 254);
  const date = params.get('date');
  const object = params.get('object');
  const action = params.get('action');
  const requestedPage = z.coerce.number().int().min(1).max(100000).parse(params.get('page') ?? 1);
  const conditions: string[] = [];
  const args: string[] = [];
  if (date) {
    conditions.push('a.created_at>=? AND a.created_at<?');
    args.push(...dateRange(date));
  }
  if (object) {
    if (!objectCodes.includes(object)) throw new AuthError('Đối tượng lọc không hợp lệ.');
    const codes = object === 'other' ? actionCodes : actionCodes.filter(code => auditActions[code].object === object);
    conditions.push(`a.action ${object === 'other' ? 'NOT IN' : 'IN'} (${codes.map(() => '?').join(',')})`);
    args.push(...codes);
  }
  if (action) {
    if (!Object.hasOwn(auditActions, action)) throw new AuthError('Hành động lọc không hợp lệ.');
    conditions.push('a.action=?');
    args.push(action);
  }
  if (q) {
    conditions.push(`instr(lower(${actor} || ' ' || a.actor || ' ' || a.target
      || ' ' || coalesce(a.ip_address,'') || ' ' || coalesce(t.name,'') || ' ' || coalesce(t.email,'')
      || ' ' || coalesce(${title},'') || ' ' || coalesce(${chapterTitle},'')),lower(?))>0`);
    args.push(q);
  }
  const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';
  const count = await db.prepare('SELECT COUNT(*) AS total ' + (q ? from : 'FROM admin_audit a') + where)
    .bind(...args).first<{ total: number }>();
  const total = count?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, pages);
  if (!total) return { items: [], page, pages, total };
  const rows = await db.prepare(`SELECT a.id,${actor} AS actor,a.action,a.target,a.details,a.created_at AS time,a.ip_address AS ip,
    CASE WHEN n.visible=1 THEN n.id END AS novelId,${title} AS novelTitle,${chapterTitle} AS chapterTitle,
    json_extract(c.data,'$.number') AS chapterNumber, COALESCE(t.name,t.email) AS targetName
    ${from}${where} ORDER BY a.created_at DESC,a.id DESC LIMIT ? OFFSET ?`)
    .bind(...args, pageSize, (page - 1) * pageSize).all<Row>();
  return { items: rows.results.map(asItem), page, pages, total };
}
