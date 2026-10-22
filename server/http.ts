import { z } from 'zod';

export class HttpError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export const id = z.string().uuid();

/** Bound JSON bodies without buffering an arbitrarily large request. */
export async function readJsonBody(request: Request) {
  const reader = request.body?.getReader(), chunks: Uint8Array[] = [];
  let length = 0;
  if (reader) {
    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        length += part.value.byteLength;
        if (length > 400000) { await reader.cancel(); throw new HttpError('Yêu cầu quá lớn.', 413); }
        chunks.push(part.value);
      }
    } finally { reader.releaseLock(); }
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new HttpError('JSON không hợp lệ.'); }
}
