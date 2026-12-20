import { AuthError, currentAccount } from '../../accounts/server/auth';
import type { Account } from '../../accounts/types';
import { z } from 'zod';

const ownerBackfill = 'novel_owners_v1';
const ownerReady = new WeakSet<D1Database>();
export async function ensureNovelOwners(db: D1Database) {
  if (ownerReady.has(db)) return;
  if (!await db.prepare('SELECT key FROM site_settings WHERE key=?').bind(ownerBackfill).first()) {
    await db.batch([
      db.prepare(`UPDATE novels SET owner_id = (
        SELECT a.actor FROM admin_audit a JOIN users u ON u.id=a.actor
        WHERE a.action='novel.create' AND a.target=novels.id
        ORDER BY a.created_at,a.id LIMIT 1
      ) WHERE owner_id IS NULL AND NOT EXISTS (SELECT 1 FROM site_settings WHERE key=?)`).bind(ownerBackfill),
      db.prepare("INSERT OR IGNORE INTO site_settings(key,value,revision,updated_at) VALUES(?,'{}',1,?)").bind(ownerBackfill,new Date().toISOString()),
    ]);
  }
  ownerReady.add(db);
}

export async function requireStaff(db: D1Database, adminOnly = false): Promise<Account> {
  const user = await currentAccount(db);
  if (!user) throw new AuthError('Hãy đăng nhập để tiếp tục.', 401);
  if (user.role !== 'ADMIN' && (adminOnly || user.role !== 'CONTRIBUTOR')) {
    throw new AuthError('Tài khoản này chưa có quyền thực hiện thao tác.', 403);
  }
  return user;
}

export async function requireNovelEditor(db: D1Database, user: Account, novelId: string) {
  z.string().uuid().parse(novelId);
  if (user.role === 'CONTRIBUTOR') await ensureNovelOwners(db);
  const novel = await db.prepare(`SELECT data,status AS visible,revision FROM novels
    WHERE id=? AND deleted_at IS NULL AND (?='ADMIN' OR owner_id=?)`)
    .bind(novelId, user.role, user.id).first<{ data: string; visible: number; revision: number }>();
  if (!novel) throw new AuthError('Không tìm thấy truyện có quyền chỉnh sửa.', 404);
  return novel;
}
