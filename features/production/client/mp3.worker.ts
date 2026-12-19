import { Mp3Encoder } from '@breezystack/lamejs';

// TTS parts are PCM16 mono, 24 kHz. One encoder preserves continuity across parts.
self.onmessage = async ({ data: parts }: MessageEvent<Blob[]>) => {
  try {
    if (!Array.isArray(parts) || !parts.length) throw new Error('Chưa có audio để tạo MP3.');
    const encoder = new Mp3Encoder(1, 24_000, 96);
    const output: Uint8Array<ArrayBuffer>[] = [];
    for (const part of parts) {
      if (!(part instanceof Blob) || !part.size || part.size % 2) throw new Error('Đoạn audio đã lưu không hợp lệ.');
      const samples = new Int16Array(await part.arrayBuffer());
      for (let offset = 0; offset < samples.length; offset += 1152) {
        const encoded = encoder.encodeBuffer(samples.subarray(offset, offset + 1152));
        if (encoded.length) output.push(new Uint8Array(encoded));
      }
    }
    const tail = encoder.flush();
    if (tail.length) output.push(new Uint8Array(tail));
    const audio = new Blob(output, { type: 'audio/mpeg' });
    if (!audio.size) throw new Error('Không tạo được file MP3.');
    self.postMessage({ audio });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Không tạo được file MP3.' });
  }
};
