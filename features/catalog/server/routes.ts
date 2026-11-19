import { z } from 'zod';
import { rankingStatement, readCatalog, readCatalogPage } from './read-model';
import { novel } from '../../novels/server/serialization';
import type { ApiContext } from '../../../server/api-context';


/** Keep endpoint validation and queries within the owning feature. */
export async function catalogRoutes(context: ApiContext): Promise<Response | undefined> {
  const { path, method, db, audio, url } = context;
  if(path==='rankings' && method==='GET'){
  const period=z.enum(['day','week','month']).parse(url.searchParams.get('period')||'month');
  const days={day:1,week:7,month:30}[period];
  const since=new Date(Date.now()-days*86400000).toISOString();
  const rows=await rankingStatement(db,since).all<{data:string;listeners:number}>();
  return Response.json({period,days,items:rows.results.map(r=>({novel:novel(r),listeners:r.listeners}))},{headers:{'Cache-Control':'no-store'}});
 }
  if(path==='catalog/all' && method==='GET'){
    const page = await readCatalogPage(db, Number(url.searchParams.get('page') || 1));
    return Response.json(page, { headers: { 'Cache-Control': 'no-store' } });
 }
  if (path === 'catalog' && method === 'GET') {
    return Response.json(await readCatalog(db, audio, url.searchParams.get('q') || ''), { headers: { 'Cache-Control': 'no-store' } });
  }

}
