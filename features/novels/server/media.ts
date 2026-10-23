import { coverKey } from '../domain/media-keys';
import { HttpError } from '../../../server/http';
import type { ApiContext } from '../../../server/api-context';


/** Keep endpoint validation and queries within the owning feature. */
export async function mediaRoutes(context: ApiContext): Promise<Response | undefined> {
  const { request, path, method, db, audio } = context;
  if(path.startsWith('media/')&&['GET','HEAD'].includes(method)){
  const key=path.slice(6);
  if(coverKey.safeParse(key).success){
   if(!(await db.prepare("SELECT id FROM novels WHERE visible=1 AND json_extract(data,'$.coverUrl')=? LIMIT 1").bind('/api/media/'+key).first()))throw new HttpError('Ảnh chưa được xuất bản.',404);
   const object=method==='HEAD'?await audio.head(key):await audio.get(key);if(!object)throw new HttpError('Không tìm thấy ảnh.',404);
   return new Response('body' in object?(object as R2ObjectBody).body:null,{headers:{'Content-Type':'image/webp','Content-Length':String(object.size),'Cache-Control':'public,max-age=60','X-Content-Type-Options':'nosniff'}});
  }
  if(!(await db.prepare("SELECT c.id FROM chapters c JOIN novels n ON n.id=c.novel_id WHERE n.visible=1 AND c.audio_key=? AND json_extract(c.data,'$.status')='PUBLISHED' LIMIT 1").bind(key).first()))throw new HttpError('Audio chưa được xuất bản.',404);
  const object=method==='HEAD'?await audio.head(key):await audio.get(key,{range:request.headers});if(!object)throw new HttpError('Không tìm thấy audio.',404);
  const headers=new Headers({'Content-Type':key.endsWith('.wav')?'audio/wav':'audio/mpeg','Accept-Ranges':'bytes','Cache-Control':'private, max-age=60',ETag:object.httpEtag});let status=200,size=object.size;
  const range='range' in object?object.range:undefined;
  if(range&&'offset' in range&&range.offset!==undefined){size=range.length??(object.size-range.offset);headers.set('Content-Range','bytes '+range.offset+'-'+(range.offset+size-1)+'/'+object.size);status=206;}
  headers.set('Content-Length',String(size));return new Response('body' in object?(object as R2ObjectBody).body:null,{status,headers});
 }
}
