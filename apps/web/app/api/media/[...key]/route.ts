import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { createStorage, LocalStorage, safeStoragePath } from '@ghien-audio/storage';
import { DomainError } from '@ghien-audio/core';
import { db } from '@/lib/db';
import { requireStaff } from '@/lib/auth';
import { handle } from '@/lib/http';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
async function serve(request: Request, context: { params: Promise<{ key: string[] }> }) {
  return handle(async () => {
    const key = (await context.params).key.join('/');
    safeStoragePath('/media', key);
    const visible = await db().query(
      `SELECT 1 FROM audio_files a JOIN chapters c ON c.active_audio_id=a.id JOIN novels n ON n.id=c.novel_id WHERE a.path=$1 AND a.qc_status='APPROVED' AND c.status='PUBLISHED' AND n.rights_status IN('OWNED','LICENSED','PUBLIC_DOMAIN') AND n.takedown_status='NONE'`,
      [key],
    );
    const isCover = /^covers\/[a-f0-9-]+\/[a-f0-9]{64}\.webp$/.test(key);
    const coverVisible = isCover && (await db().query("SELECT 1 FROM novels n WHERE n.cover_url=$1 AND n.rights_status IN('OWNED','LICENSED','PUBLIC_DOMAIN') AND n.takedown_status='NONE' AND EXISTS(SELECT 1 FROM chapters c WHERE c.novel_id=n.id AND c.status='PUBLISHED')", ['/api/media/'+key])).rowCount;
    if (!visible.rowCount && !coverVisible) await requireStaff();
    const storage = createStorage();
    if (!(storage instanceof LocalStorage))
      return Response.redirect(await storage.getSignedUrl(key, 3600), 307);
    const path = safeStoragePath(storage.root, key);
    let size: number;
    try {
      size = (await stat(path)).size;
    } catch {
      throw new DomainError('NOT_FOUND', 'Không tìm thấy tệp audio.', 404);
    }
    const headers = new Headers({
      'Content-Type': isCover ? 'image/webp' : key.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    let start = 0,
      end = size - 1,
      status = 200;
    const range = request.headers.get('range');
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2]))
        return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
      if (!match[1]) {
        start = Math.max(0, size - Number(match[2]));
      } else {
        start = Number(match[1]);
        if (match[2]) end = Math.min(end, Number(match[2]));
      }
      if (
        !Number.isSafeInteger(start) ||
        !Number.isSafeInteger(end) ||
        start > end ||
        start >= size
      )
        return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
      status = 206;
      headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
    }
    headers.set('Content-Length', String(end - start + 1));
    const body =
      request.method === 'HEAD'
        ? null
        : (Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream);
    return new Response(body, { status, headers });
  });
}
export const GET = serve;
export const HEAD = serve;
