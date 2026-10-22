import { readNovelDetail } from './read-model';
import type { ApiContext } from '../../../server/api-context';

export async function novelsRoutes(context: ApiContext): Promise<Response | undefined> {
  const { path, method, db } = context;
  if (path.startsWith('novels/') && method === 'GET') return Response.json(await readNovelDetail(db, path.slice(7)));
}
