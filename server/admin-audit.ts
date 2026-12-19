import { isIP } from 'node:net';

// Put immediately after the successful mutation in the same D1 batch.
export function auditChange(db: D1Database, actor: string, action: string, target: string, details: unknown, at: string, request?: Request) {
  const address = request?.headers.get('cf-connecting-ip')?.trim() ?? '';
  return db.prepare(`INSERT INTO admin_audit(id,actor,action,target,details,created_at,actor_name,ip_address)
    SELECT ?,?,?,?,?,?,(SELECT name FROM users WHERE id=?),? WHERE changes()=1`)
    .bind(crypto.randomUUID(),actor,action,target,JSON.stringify(details),at,actor,isIP(address) ? address : null);
}
