import { z } from 'zod';
import { currentAccount } from '../../accounts/server/auth';
import { requireUser } from '../../accounts/server/require-user';
import { HttpError, id, readJsonBody } from '../../../server/http';
import type { NovelRating } from '../types';
import { readNovelDetail } from './read-model';
import type { ApiContext } from '../../../server/api-context';

const ratingInput = z.object({ score: z.number().int().min(1).max(5) }).strict();
type RatingSummary = Omit<NovelRating, 'authenticated'>;

function ratingQuery(db: D1Database, novelId: string, userId: string | null) {
  return db.prepare(`
    SELECT AVG(r.score) AS average, COUNT(r.score) AS count,
      MAX(CASE WHEN r.user_id = ? THEN r.score END) AS myScore
    FROM novels n
    LEFT JOIN novel_ratings r ON r.novel_id = n.id
    WHERE n.id = ? AND n.status = 1 AND n.deleted_at IS NULL
    GROUP BY n.id
  `).bind(userId, novelId);
}

function ratingResponse(summary: RatingSummary | null | undefined, authenticated: boolean) {
  if (!summary) throw new HttpError('Không tìm thấy truyện.', 404);
  return Response.json({ ...summary, authenticated }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function novelsRoutes(context: ApiContext): Promise<Response | undefined> {
  const { request, path, method, db } = context;
  const rating = /^novels\/([^/]+)\/rating$/.exec(path);
  if (rating && (method === 'GET' || method === 'POST')) {
    const novelId = id.parse(rating[1]);
    if (method === 'GET') {
      const user = await currentAccount(db);
      const summary = await ratingQuery(db, novelId, user?.id ?? null).first<RatingSummary>();
      return ratingResponse(summary, Boolean(user));
    }

    const user = await requireUser(db, request);
    const { score } = ratingInput.parse(await readJsonBody(request));
    const [, result] = await db.batch<RatingSummary>([
      db.prepare(`
        INSERT INTO novel_ratings (novel_id, user_id, score)
        SELECT id, ?, ? FROM novels WHERE id = ? AND status = 1 AND deleted_at IS NULL
        ON CONFLICT(novel_id, user_id) DO UPDATE SET score = excluded.score
      `).bind(user.id, score, novelId),
      ratingQuery(db, novelId, user.id),
    ]);
    return ratingResponse(result.results[0], true);
  }
  if (path.startsWith('novels/') && method === 'GET') return Response.json(await readNovelDetail(db, path.slice(7)));
}
