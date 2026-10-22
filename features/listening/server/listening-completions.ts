import {z} from 'zod';
import { AuthError } from '../../accounts/server/auth-error';
const inputSchema=z.object({novelId:z.string().uuid(),chapterId:z.string().uuid(),completedAt:z.string().datetime().optional()}).strict();
export async function recordListeningCompletion(db:D1Database,listener:string,raw:unknown) {
 const input=inputSchema.parse(raw),now=new Date().toISOString();
 const completedAt=input.completedAt&&input.completedAt<now?input.completedAt:now;
 const chapter=await db.prepare("SELECT c.id FROM chapters c JOIN novels n ON n.id=c.novel_id WHERE c.id=? AND c.novel_id=? AND n.visible=1 AND json_extract(c.data,'$.status')='PUBLISHED' AND c.audio_key<>''").bind(input.chapterId,input.novelId).first();
 if(!chapter)throw new AuthError('Chương không còn được xuất bản.',404);
 await db.batch([
  db.prepare("INSERT INTO listening_completions(listener,chapter_id,completed_at) SELECT ?,id,? FROM chapters WHERE id=? AND novel_id=? AND json_extract(data,'$.status')='PUBLISHED' AND audio_key<>'' ON CONFLICT(listener,chapter_id) DO UPDATE SET completed_at=MAX(listening_completions.completed_at,excluded.completed_at)").bind(listener,completedAt,input.chapterId,input.novelId),
  db.prepare("UPDATE novels SET data=json_set(data,'$.listeningCount',(SELECT COUNT(DISTINCT p.listener) FROM listening_completions p JOIN chapters c ON c.id=p.chapter_id WHERE c.novel_id=novels.id AND json_extract(c.data,'$.status')='PUBLISHED')) WHERE id=?").bind(input.novelId),
 ]);
 return {ok:true};
}
