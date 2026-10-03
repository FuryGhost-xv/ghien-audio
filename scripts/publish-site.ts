import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Database } from '@ghien-audio/database';
import { LocalStorage, safeStoragePath } from '@ghien-audio/storage';
import { publicNovel } from '../apps/web/lib/dto';

const origin = process.env.SITES_URL;
const token = process.env.SITES_PUBLISH_TOKEN;
const novelId = process.argv[2];
if (!origin || !token || !novelId || !process.env.DATABASE_URL) throw new Error('Set SITES_URL/SITES_PUBLISH_TOKEN and pass the published novel UUID.');
const site = new URL(origin);
if (site.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(site.hostname)) throw new Error('Site must use HTTPS');
const database = new Database(process.env.DATABASE_URL);
const storage = new LocalStorage();
async function send(path: string, method: string, bytes?: Uint8Array | string, type = 'application/json') {
  const response = await fetch(new URL(path, site), { method, redirect: 'error', headers: { Authorization: `Bearer ${token}`, 'Content-Type': type }, body: bytes as BodyInit | undefined });
  if (!response.ok) throw new Error(`Sites returned ${response.status}: ${(await response.text()).slice(0, 500)}`);
  return response.json();
}
try {
  if (process.argv.includes('--unpublish')) {
    await send(`/api/sync/novels/${encodeURIComponent(novelId)}`, 'DELETE');
    console.log('Removed novel from Site catalog. Cached media can persist for up to 60 seconds.');
  } else {
    const detail = await database.getPublicNovel(novelId);
    if (detail.chapters.length > 80) throw new Error('This initial Sites bridge supports at most 80 published chapters per novel.');
    const chapters = [];
    for (const chapter of detail.chapters) {
      if (!chapter.audioPath || chapter.status !== 'PUBLISHED') throw new Error('Only published audio can be synchronized');
      const bytes = await readFile(safeStoragePath(storage.root, chapter.audioPath));
      const digest = createHash('sha256').update(bytes).digest('hex');
      const key = `${detail.novel.id}/${chapter.id}/${digest}.mp3`;
      await send(`/api/sync/audio/${key}`, 'PUT', bytes, 'audio/mpeg');
      chapters.push({ id: chapter.id, novelId: chapter.novelId, number: chapter.number, title: chapter.title, status: 'PUBLISHED', durationSeconds: chapter.durationSeconds, publishedAt: chapter.publishedAt, audioKey: key });
    }
    const novel = publicNovel(detail.novel);
    if(novel.coverUrl.startsWith('/api/media/covers/')) {
      const key=novel.coverUrl.slice('/api/media/'.length);
      const bytes=await readFile(safeStoragePath(storage.root,key));
      await send('/api/sync/covers/'+key,'PUT',bytes,'image/webp');
    }
    await send('/api/sync', 'POST', JSON.stringify({ novel, chapters }));
    console.log(`Synchronized ${chapters.length} chapter(s). ${new URL(`/novels/${novelId}`, site)}`);
  }
} finally { await database.close(); }
