import { z } from 'zod';
import { listenerIdentity, requireSameOrigin } from '../../accounts/server/auth';
import { readCollections, writeCollection } from './collections';
import { novel } from '../../novels/server/serialization';
import { HttpError, id, readJsonBody as body } from '../../../server/http';
import type { ApiContext } from '../../../server/api-context';


/** Keep endpoint validation and queries within the owning feature. */
export async function libraryRoutes(context: ApiContext): Promise<Response | undefined> {
  const { request, path, method, db } = context;
  if(path==='collections'){
  const actor=await listenerIdentity(db);
  if(method==='POST')requireSameOrigin(request);
  const data=method==='POST'?await writeCollection(db,actor,await body(request)):await readCollections(db,actor);
  return Response.json(data,{headers:{'Cache-Control':'private, no-store'}});
 }
  if(path==='library'){
  const actor=await listenerIdentity(db);
  if(method==='POST')requireSameOrigin(request);
  if(method==='POST'){
   const input=z.object({novelId:id,kind:z.enum(['favorite','follow']).default('follow'),active:z.boolean()}).parse(await body(request));
   if(!(await db.prepare("SELECT id FROM novels WHERE id=? AND visible=1").bind(input.novelId).first()))throw new HttpError('Không tìm thấy truyện.',404);
   await(input.active?db.prepare("INSERT OR IGNORE INTO reader_items(id,listener,novel_id,kind) VALUES(lower(hex(randomblob(16))),?,?,?)"):db.prepare("DELETE FROM reader_items WHERE listener=? AND novel_id=? AND kind=? AND collection_id IS NULL")).bind(actor,input.novelId,input.kind).run();return Response.json({ok:true});
  }
  const rows=await db.prepare("SELECT n.data,l.kind FROM reader_items l JOIN novels n ON n.id=l.novel_id WHERE l.listener=? AND l.collection_id IS NULL AND n.visible=1").bind(actor).all<{data:string;kind:string}>();return Response.json({following:rows.results.filter(r=>r.kind==='follow').map(novel),favorites:rows.results.filter(r=>r.kind==='favorite').map(novel)},{headers:{'Cache-Control':'private, no-store'}});
 }
}
