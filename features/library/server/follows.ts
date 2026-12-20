import type { FollowState } from '../types';

// Count real accounts plus an explicitly recorded test baseline; never create synthetic accounts.
export async function readFollows(db: D1Database, actor: string | null, novelId?: string): Promise<FollowState[]> {
  const rows = await db.prepare(`
    SELECT n.id, COUNT(u.id) + MAX(COALESCE(json_extract(n.data,'$.testFollowerOffset'),0)) AS followers,
      MAX(CASE WHEN r.listener=? AND u.id IS NOT NULL THEN 1 ELSE 0 END) AS following
    FROM novels n
    LEFT JOIN collection_items r ON r.novel_id=n.id AND r.kind='follow' AND r.collection_id IS NULL
    LEFT JOIN users u ON u.id=substr(r.listener,9) AND substr(r.listener,1,8)='account:'
    WHERE n.status=1 ${novelId ? 'AND n.id=?' : ''}
    GROUP BY n.id
  `).bind(actor || '', ...(novelId ? [novelId] : [])).all<{ id: string; followers: number; following: number }>();
  return rows.results.map(row => ({ id: row.id, followers: Number(row.followers), following: Boolean(row.following) }));
}
