import {z} from 'zod';
import { AuthError } from '../../accounts/server/auth-error';
const inputSchema=z.object({
 novelId:z.string().uuid(),chapterId:z.string().uuid(),completedAt:z.string().datetime().optional(),
 playbackId:z.string().uuid().optional(),
}).strict();

export const novelListeningCountSql = `(SELECT COUNT(*) FROM listening_completions p JOIN chapters c ON c.id=p.chapter_id
  WHERE c.novel_id=novels.id AND json_extract(c.data,'$.status')='PUBLISHED')`;

export async function recordListeningCompletion(db:D1Database,listener:string,raw:unknown) {
 const input=inputSchema.parse(raw),now=new Date().toISOString();
 const completedAt=input.completedAt&&input.completedAt<now?input.completedAt:now;
 const chapter=await db.prepare("SELECT c.id FROM chapters c JOIN novels n ON n.id=c.novel_id WHERE c.id=? AND c.novel_id=? AND n.status=1 AND json_extract(c.data,'$.status')='PUBLISHED' AND c.audio_key<>''").bind(input.chapterId,input.novelId).first();
 if(!chapter)throw new AuthError('Chương không còn được xuất bản.',404);
 await db.batch([
  db.prepare(`INSERT INTO listening_completions(listener,chapter_id,completed_at,playback_id)
    SELECT ?,id,?,? FROM chapters WHERE id=? AND novel_id=? AND json_extract(data,'$.status')='PUBLISHED' AND audio_key<>''
    ON CONFLICT(listener,chapter_id,playback_id) DO UPDATE
      SET completed_at=MAX(listening_completions.completed_at,excluded.completed_at)
      WHERE excluded.playback_id=''
    ON CONFLICT DO NOTHING`).bind(listener,completedAt,input.playbackId??'',input.chapterId,input.novelId),
  db.prepare(`UPDATE novels SET data=json_set(data,'$.listeningCount',${novelListeningCountSql}) WHERE id=?`).bind(input.novelId),
 ]);
 return {ok:true};
}
