import { z } from 'zod';
import { rankingItem, rankingStatement, readCatalog, readCatalogPage, type RankingRow } from './read-model';
import type { ApiContext } from '../../../server/api-context';


/** Keep endpoint validation and queries within the owning feature. */
export async function catalogRoutes(context: ApiContext): Promise<Response | undefined> {
  const { path, method, db, audio, url } = context;
  if(path==='rankings' && method==='GET'){
  const period=z.enum(['day','week','month']).parse(url.searchParams.get('period')||'month');
  const days={day:1,week:7,month:30}[period];
  const since=new Date(Date.now()-days*86400000).toISOString();
  const { results } = await rankingStatement(db,since).all<RankingRow>();
  return Response.json({ period, days, items: results.map(rankingItem) }, { headers: { 'Cache-Control': 'no-store' } });
 }
  if(path==='catalog/all' && method==='GET'){
    const page = await readCatalogPage(db, Number(url.searchParams.get('page') || 1));
    return Response.json(page, { headers: { 'Cache-Control': 'no-store' } });
 }
  if (path === 'catalog' && method === 'GET') {
    return Response.json(await readCatalog(db, audio, url.searchParams.get('q') || ''), { headers: { 'Cache-Control': 'no-store' } });
  }

}
