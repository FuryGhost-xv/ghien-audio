import { z } from 'zod';
import { catalogPage } from '../domain/catalog-pagination';
import { readCatalog } from './read-model';
import { novel } from '../../novels/server/serialization';
import type { ApiContext } from '../../../server/api-context';


/** Keep endpoint validation and queries within the owning feature. */
export async function catalogRoutes(context: ApiContext): Promise<Response | undefined> {
  const { path, method, db, audio, url } = context;
  if(path==='rankings' && method==='GET'){
  const period=z.enum(['day','week','month']).parse(url.searchParams.get('period')||'month');
  const days={day:1,week:7,month:30}[period];
  const since=new Date(Date.now()-days*86400000).toISOString();
  const rows=await db.prepare("SELECT n.data,COUNT(DISTINCT p.listener) AS listeners FROM novels n LEFT JOIN chapters c ON c.novel_id=n.id AND json_extract(c.data,'$.status')='PUBLISHED' LEFT JOIN listening_completions p ON p.chapter_id=c.id AND p.completed_at>=? WHERE n.visible=1 GROUP BY n.id ORDER BY listeners DESC,json_extract(n.data,'$.updatedAt') DESC,n.id ASC LIMIT 7").bind(since).all<{data:string;listeners:number}>();
  return Response.json({period,days,items:rows.results.map(r=>({novel:novel(r),listeners:r.listeners}))},{headers:{'Cache-Control':'no-store'}});
 }
  if(path==='catalog/all' && method==='GET'){
  const count=await db.prepare("SELECT COUNT(*) AS total FROM novels WHERE visible=1").first<{total:number}>();
  const paging=catalogPage(count?.total||0,Number(url.searchParams.get('page')||1));
  const rows=await db.prepare("SELECT data FROM novels WHERE visible=1 ORDER BY json_extract(data,'$.updatedAt') DESC, id ASC LIMIT ? OFFSET ?").bind(paging.pageSize,paging.offset).all<{data:string}>();
  return Response.json({...paging,novels:rows.results.map(novel)},{headers:{'Cache-Control':'no-store'}});
 }
  if (path === 'catalog' && method === 'GET') {
    return Response.json(await readCatalog(db, audio, url.searchParams.get('q') || ''), { headers: { 'Cache-Control': 'no-store' } });
  }

}
