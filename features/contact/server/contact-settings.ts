import { z } from 'zod';
import { AuthError } from '../../accounts/server/auth-error';
import type { ContactSettings } from '../types';
import { auditChange } from '../../../server/admin-audit';

const phone = z.string().max(40, 'Số điện thoại quá dài.').trim()
  .transform(value => value.replace(/[\s()-]/g, ''))
  .refine(value => value === '' || /^\+?\d{7,15}$/.test(value), 'Nhập số điện thoại từ 7 đến 15 chữ số.');
const zaloUrl = z.string().max(500, 'Liên kết quá dài.').trim().refine(value => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return /^https?:\/\//i.test(value) && !url.username && !url.password;
  } catch { return false; }
}, 'Dán liên kết bắt đầu bằng http:// hoặc https://, không chứa thông tin đăng nhập.');
const contactInput = z.object({
  config: z.object({ phone, zaloUrl }).strict(),
  revision: z.number().int().nonnegative(),
}).strict();

export async function readContactSettings(db: D1Database): Promise<ContactSettings> {
  const row = await db.prepare("SELECT value,revision FROM site_settings WHERE key='contact_links'")
    .first<{ value: string; revision: number }>();
  return row ? { config: JSON.parse(row.value), revision: row.revision }
    : { config: { phone: '', zaloUrl: '' }, revision: 0 };
}

export async function saveContactSettings(db: D1Database, raw: unknown, actor: string, request?: Request) {
  const parsed = contactInput.safeParse(raw);
  if (!parsed.success) throw new AuthError(parsed.error.issues[0].message);
  const { config, revision } = parsed.data;
  const before = await readContactSettings(db);
  const value = JSON.stringify(config), now = new Date().toISOString();
  const saved = await db.batch([
    db.prepare("INSERT INTO site_settings(key,value,revision,updated_at) SELECT 'contact_links',?,1,? WHERE (?=0 OR EXISTS (SELECT 1 FROM site_settings WHERE key='contact_links')) ON CONFLICT(key) DO UPDATE SET value=?,revision=site_settings.revision+1,updated_at=? WHERE site_settings.revision=?")
      .bind(value, now, revision, value, now, revision),
    auditChange(db, actor, 'contact.save', 'contact_links', { before: before.config, after: config }, now, request),
  ]);
  if (!saved[0].meta.changes) throw new AuthError('Thông tin liên hệ vừa được thay đổi. Hãy tải lại trước khi lưu.', 409);
  return { config, revision: revision + 1, message: 'Đã lưu thông tin liên hệ.' };
}
