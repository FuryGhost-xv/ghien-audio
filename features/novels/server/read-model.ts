import { id, HttpError } from '../../../server/http';
import { novel, chapter } from './serialization';
import type { NovelDetail } from '../types';
export async function readNovelDetail(db: D1Database, novelId: string): Promise<NovelDetail> {
  id.parse(novelId);
  const [details, chapters] = await db.batch([
    db.prepare('SELECT data FROM novels WHERE id=? AND visible=1').bind(novelId),
    db.prepare("SELECT data,audio_key FROM chapters WHERE novel_id=? AND ((json_extract(data,'$.status')='PUBLISHED' AND audio_key<>'') OR json_extract(data,'$.status')='UPCOMING')").bind(novelId),
  ]);
  const row = details.results[0] as { data: string } | undefined;
  if (!row) throw new HttpError('Không tìm thấy truyện.', 404);
  const story = novel(row);
  return { novel: story, chapters: (chapters.results as { data: string; audio_key: string }[]).map(row => chapter(row, story.voiceName ?? '')).sort((a, b) => a.number - b.number) };
}
