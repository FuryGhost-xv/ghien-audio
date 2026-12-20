import { z } from 'zod';
import type { Account } from '../../accounts/types';
import { AuthError, requireSameOrigin } from '../../accounts/server/auth';
import type { AdminNovel } from '../types';
import { coverContentType, coverKey } from '../../novels/domain/media-keys';
import { auditChange } from '../../../server/admin-audit';

export const MAX_COVER_BYTES = 8 * 1024 * 1024;
const uuid = z.string().uuid();
const revisionHeader = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().nonnegative().safe());
type NovelRow = { data: string; visible: number; revision: number };
type ImageKind = 'cover' | 'background';
type ImageSize = { width: number; height: number };

function imageSize(bytes: Uint8Array, type: string): ImageSize | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (offset: number, length: number) => String.fromCharCode(...bytes.subarray(offset, offset + length));
  if (type === 'image/png') {
    if (bytes.length < 45 || text(0, 8) !== '\x89PNG\r\n\x1a\n' || view.getUint32(8) !== 13 || text(12, 4) !== 'IHDR') return null;
    let offset = 8, hasData = false;
    while (offset + 12 <= bytes.length) {
      const length = view.getUint32(offset), chunk = text(offset + 4, 4), next = offset + 12 + length;
      if (next > bytes.length || chunk === 'acTL') return null;
      if (chunk === 'IDAT') hasData = true;
      if (chunk === 'IEND') return length === 0 && next === bytes.length && hasData
        ? { width: view.getUint32(16), height: view.getUint32(20) } : null;
      offset = next;
    }
    return null;
  }
  if (type === 'image/jpeg') {
    if (bytes.length < 16 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) return null;
    let offset = 2, size: ImageSize | null = null;
    while (offset + 4 <= bytes.length) {
      if (bytes[offset++] !== 0xff) return null;
      while (bytes[offset] === 0xff) offset++;
      const marker = bytes[offset++];
      if (offset + 2 > bytes.length) return null;
      const length = view.getUint16(offset);
      if (length < 2 || offset + length > bytes.length - 2) return null;
      if (marker === 0xda) return size && offset + length < bytes.length - 2 ? size : null;
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        if (length < 8 || size) return null;
        size = { width: view.getUint16(offset + 5), height: view.getUint16(offset + 3) };
      }
      offset += length;
    }
    return null;
  }
  if (type === 'image/webp') {
    if (bytes.length < 26 || text(0, 4) !== 'RIFF' || text(8, 4) !== 'WEBP' || view.getUint32(4, true) + 8 !== bytes.length) return null;
    let offset = 12, size: ImageSize | null = null, canvas: ImageSize | null = null;
    while (offset + 8 <= bytes.length) {
      const chunk = text(offset, 4), length = view.getUint32(offset + 4, true), data = offset + 8;
      const next = data + length + (length % 2);
      if (next > bytes.length || chunk === 'ANIM' || chunk === 'ANMF') return null;
      if (chunk === 'VP8X') {
        if (length < 10 || canvas || bytes[data] & 2) return null;
        canvas = { width: 1 + bytes[data + 4] + (bytes[data + 5] << 8) + (bytes[data + 6] << 16), height: 1 + bytes[data + 7] + (bytes[data + 8] << 8) + (bytes[data + 9] << 16) };
      }
      if (chunk === 'VP8 ') {
        if (length < 10 || size || text(data + 3, 3) !== '\x9d\x01\x2a') return null;
        size = { width: view.getUint16(data + 6, true) & 0x3fff, height: view.getUint16(data + 8, true) & 0x3fff };
      }
      if (chunk === 'VP8L') {
        if (length < 5 || size || bytes[data] !== 0x2f) return null;
        const packed = view.getUint32(data + 1, true);
        size = { width: (packed & 0x3fff) + 1, height: ((packed >>> 14) & 0x3fff) + 1 };
      }
      offset = next;
    }
    if (offset !== bytes.length || canvas && (!size || canvas.width !== size.width || canvas.height !== size.height)) return null;
    return size;
  }
  return null;
}

async function readCover(request: Request, type: string, kind: ImageKind): Promise<Uint8Array> {
  const declared = request.headers.get('content-length');
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) < 1 || Number(declared) > MAX_COVER_BYTES)) throw new AuthError('Chọn ảnh JPG, PNG hoặc WebP tối đa 8 MB.', 413);
  const reader = request.body?.getReader();
  if (!reader) throw new AuthError('Chưa chọn ảnh.');
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.byteLength;
      if (length > MAX_COVER_BYTES) { await reader.cancel(); throw new AuthError('Ảnh vượt quá 8 MB.', 413); }
      chunks.push(part.value);
    }
  } finally { reader.releaseLock(); }
  if (declared !== null && Number(declared) !== length) throw new AuthError('Ảnh tải lên chưa hoàn tất. Hãy thử lại.');
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const size = imageSize(bytes, type);
  if (!size || size.width < 1 || size.height < 1 || size.width > 8192 || size.height > 8192 || size.width * size.height > 40_000_000) throw new AuthError('Ảnh không hợp lệ, có chuyển động hoặc kích thước quá lớn (tối đa 8192 px mỗi cạnh, 40 triệu điểm ảnh).');
  if (kind === 'background' && size.width <= size.height) throw new AuthError('Ảnh bìa phải là ảnh ngang. Khuyến nghị 1600 × 900 px (16:9).');
  return bytes;
}

export async function uploadNovelImage(db: D1Database, bucket: R2Bucket, request: Request, user: Account, novelId: string, kind: ImageKind) {
  if (request.method !== 'POST') throw new AuthError('Phương thức không được hỗ trợ.', 405);
  requireSameOrigin(request);
  uuid.parse(novelId);
  const revision = revisionHeader.parse(request.headers.get('x-novel-revision'));
  const row = await db.prepare('SELECT data,status AS visible,revision FROM novels WHERE id=?').bind(novelId).first<NovelRow>();
  if (!row) throw new AuthError('Không tìm thấy truyện.', 404);
  if (row.revision !== revision) throw new AuthError('Truyện vừa được thay đổi. Hãy tải lại trước khi đổi ảnh.', 409);
  const type = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const extension = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as Record<string, string>)[type];
  if (!extension) throw new AuthError('Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.');
  const bytes = await readCover(request, type, kind);
  const key = `covers/${novelId}/${(crypto.randomUUID() + crypto.randomUUID()).replaceAll('-', '')}.${extension}`;
  await bucket.put(key, bytes, { httpMetadata: { contentType: type } });
  const field = kind === 'cover' ? 'coverUrl' : 'backgroundUrl';
  const before = JSON.parse(row.data), imageUrl = '/api/media/' + key;
  const saved = await db.batch([
    db.prepare('UPDATE novels SET data=json_set(data,?,?),admin_overrides=json_set(admin_overrides,?,?),revision=revision+1 WHERE id=? AND revision=?').bind('$.' + field, imageUrl, '$.' + field, imageUrl, novelId, revision),
    auditChange(db, user.id, 'novel.' + kind, novelId, { before: before[field] ?? null, after: imageUrl }, new Date().toISOString(), request),
    db.prepare('SELECT data,status AS visible,revision FROM novels WHERE id=?').bind(novelId),
  ]);
  if (!saved[0].meta.changes) {
    await bucket.delete(key).catch(() => {});
    throw new AuthError('Truyện vừa được thay đổi. Hãy tải lại trước khi đổi ảnh.', 409);
  }
  const result = saved[2].results[0] as NovelRow;
  const novel: AdminNovel = { ...JSON.parse(result.data), visible: Boolean(result.visible), revision: result.revision };
  return { novel, message: kind === 'cover' ? 'Đã cập nhật ảnh đại diện.' : 'Đã cập nhật ảnh bìa.' };
}

export async function readNovelImage(db: D1Database, bucket: R2Bucket, request: Request, novelId: string, kind: ImageKind) {
  if (!['GET', 'HEAD'].includes(request.method)) throw new AuthError('Phương thức không được hỗ trợ.', 405);
  uuid.parse(novelId);
  const field = kind === 'cover' ? 'coverUrl' : 'backgroundUrl';
  const row = await db.prepare('SELECT json_extract(data,?) AS imageUrl FROM novels WHERE id=?').bind('$.' + field, novelId).first<{ imageUrl: string | null }>();
  const key = row?.imageUrl?.startsWith('/api/media/') ? row.imageUrl.slice(11) : '';
  if (!coverKey.safeParse(key).success || !key.startsWith(`covers/${novelId}/`)) throw new AuthError('Truyện chưa có ảnh tải lên.', 404);
  const object = request.method === 'HEAD' ? await bucket.head(key) : await bucket.get(key);
  if (!object) throw new AuthError('Không tìm thấy ảnh.', 404);
  return new Response('body' in object ? (object as R2ObjectBody).body : null, { headers: {
    'Content-Type': coverContentType(key), 'Content-Length': String(object.size), 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
  } });
}
