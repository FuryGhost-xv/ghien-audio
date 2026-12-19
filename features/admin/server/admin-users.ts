import { z } from 'zod';
import { accountRoles, type Account } from '../../accounts/types';
import { AuthError } from '../../accounts/server/auth';
import { auditChange } from '../../../server/admin-audit';

export async function manageAccounts(db: D1Database, admin: Account, request: Request, raw?: unknown) {
  if (request.method === 'GET') {
    const query = new URL(request.url).searchParams;
    const term = (query.get('q') ?? '').trim().slice(0, 254);
    const page = z.coerce.number().int().min(1).max(100000).parse(query.get('page') ?? 1);
    const { results } = await db.prepare(`SELECT id,name,email,role FROM users
      WHERE instr(lower(email),lower(?))>0 OR instr(lower(name),lower(?))>0
      ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET ?`).bind(term, term, (page-1)*50).all();
    return { users: results.slice(0,50), page, hasNext: results.length > 50 };
  }

  const { id, expectedRole, role } = z.object({
    id: z.string().uuid(), expectedRole: z.enum(accountRoles), role: z.enum(accountRoles),
  }).strict().parse(raw);
  const saved = await db.batch([
    db.prepare(`UPDATE users SET role=? WHERE id=? AND role=? AND role<>?
      AND EXISTS (SELECT 1 FROM users WHERE id=? AND role='ADMIN')
      AND (role<>'ADMIN' OR EXISTS (SELECT 1 FROM users WHERE id<>? AND role='ADMIN'))`)
      .bind(role,id,expectedRole,role,admin.id,id),
    auditChange(db, admin.id, 'admin.role', id, { before: expectedRole, after: role }, new Date().toISOString(), request),
    db.prepare('SELECT role FROM users WHERE id=?').bind(id),
  ]);
  const target = saved[2].results[0] as { role: string } | undefined;
  if (!target) throw new AuthError('Không tìm thấy tài khoản.',404);
  if (!saved[0].meta.changes && target.role !== role) {
    if (target.role !== expectedRole) throw new AuthError('Vai trò đã thay đổi. Hãy tải lại danh sách.',409);
    throw new AuthError('Không thể đổi quyền. Website cần giữ ít nhất một quản trị viên.',409);
  }
  return { message:'Đã lưu vai trò.' };
}
