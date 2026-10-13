import { HttpError, id } from '../../../server/http';
import { novel, chapter } from './serialization';
import type { ApiContext } from '../../../server/api-context';


/** Keep endpoint validation and queries within the owning feature. */
export async function novelsRoutes(context: ApiContext): Promise<Response | undefined> {
  const { path, method, db } = context;
  if(path.startsWith('novels/')&&method==='GET'){
  const novelId=id.parse(path.slice(7)),row=await db.prepare("SELECT data FROM novels WHERE id=? AND visible=1").bind(novelId).first<{data:string}>();if(!row)throw new HttpError('Không tìm thấy truyện.',404);
  const rows=await db.prepare("SELECT data,audio_key FROM chapters WHERE novel_id=? AND json_extract(data,'$.status')='PUBLISHED' AND audio_key<>''").bind(novelId).all<{data:string;audio_key:string}>();return Response.json({novel:novel(row),chapters:rows.results.map(chapter).sort((a,b)=>a.number-b.number)});
 }
}
