import { HttpError } from '../../../server/http';
import { productionVoices } from '../types';

type SpeechConfig = {
  speechifyApiKey?: string;
  fetcher?: typeof fetch;
};

function escapeXml(text: string) {
  return text.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
  })[character]!);
}

// Speechify WAV may contain metadata chunks before the PCM data.
function wavePcm(encoded: string) {
  const wave = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
  const invalid = () => new Error('Invalid PCM WAV');
  const view = new DataView(wave.buffer, wave.byteOffset, wave.byteLength);
  const text = (start: number, end: number) => new TextDecoder().decode(wave.subarray(start, end));
  if (wave.length < 12 || text(0, 4) !== 'RIFF' || text(8, 12) !== 'WAVE') throw invalid();
  // Speechify uses 0xffffffff for lengths not known when streaming starts.
  const streamingSize = view.getUint32(4, true) === 0xffffffff;
  const end = streamingSize ? wave.length : view.getUint32(4, true) + 8;
  if (end !== wave.length) throw invalid();
  let validFormat = false;
  let pcm: Uint8Array | undefined;
  let offset = 12;
  while (offset + 8 <= end) {
    const kind = text(offset, offset + 4);
    const start = offset + 8;
    const size = view.getUint32(offset + 4, true);
    const length = streamingSize && kind === 'data' && size === 0xffffffff ? end - start : size;
    if (start + length > end) throw invalid();
    if (kind === 'fmt ') {
      if (length < 16 || view.getUint16(start, true) !== 1 || view.getUint16(start + 2, true) !== 1
        || view.getUint32(start + 4, true) !== 24_000 || view.getUint32(start + 8, true) !== 48_000
        || view.getUint16(start + 12, true) !== 2 || view.getUint16(start + 14, true) !== 16) throw invalid();
      validFormat = true;
    }
    if (kind === 'data') {
      if (pcm) throw invalid();
      pcm = wave.subarray(start, start + length);
    }
    offset = start + length + (length % 2);
  }
  if (offset !== end || !validFormat || !pcm) throw invalid();
  return pcm;
}

export async function createVoicePcm(config: SpeechConfig, input: string, voiceId: string) {
  const voice = productionVoices.find(item => item.id === voiceId);
  if (!voice) throw new HttpError('Giọng đọc không hợp lệ.', 400);
  const apiKey = config.speechifyApiKey?.trim();
  if (!apiKey) throw new HttpError('Chưa cấu hình SPEECHIFY_API_KEY cho SpeechifyAI.', 409);
  if (!input.trim() || [...input].length > 2_000) {
    throw new HttpError('SpeechifyAI nhận từ 1 đến 2.000 ký tự mỗi đoạn.', 400);
  }

  let response: Response;
  try {
    response = await (config.fetcher || fetch)('https://api.speechify.ai/v1/audio/speech', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json', 'Speechify-Version': '2026-09-30',
      },
      body: JSON.stringify({
        input: `<speak>${escapeXml(input)}</speak>`,
        voice_id: voice.name, model: 'simba-3.5', language: 'vi-VN', output_format: 'wav_24000',
      }),
      redirect: 'manual',
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new HttpError('Không kết nối được SpeechifyAI hoặc yêu cầu đã quá thời gian. Hãy thử tiếp tục sau.', 502);
  }
  if (response.status === 429) {
    throw new HttpError('SpeechifyAI đang giới hạn yêu cầu hoặc đã hết hạn mức. Kiểm tra tài khoản rồi thử tiếp tục sau.', 429);
  }
  if (response.status === 402) {
    throw new HttpError('SpeechifyAI đã hết số dư hoặc hạn mức của gói đang dùng. Kiểm tra hạn mức trước khi tiếp tục.', 402);
  }
  if (response.status === 401 || response.status === 403) {
    throw new HttpError('SpeechifyAI từ chối truy cập. Kiểm tra khóa API, quyền sử dụng và hạn mức dịch vụ.', 502);
  }
  if (!response.ok) {
    throw new HttpError(`SpeechifyAI chưa thể tạo audio (HTTP ${response.status}). Hãy kiểm tra cấu hình và thử lại.`, 502);
  }

  let pcm: Uint8Array;
  try {
    const result = await response.json() as { audio_data?: string; audio_format?: string; output_format?: string };
    if (result.audio_format !== 'wav'
      || (result.output_format !== undefined && result.output_format !== 'wav_24000')
      || typeof result.audio_data !== 'string' || !result.audio_data) throw new Error('Missing WAV');
    pcm = wavePcm(result.audio_data);
  } catch {
    throw new HttpError('SpeechifyAI chưa trả về WAV mono 16 bit 24 kHz hợp lệ. Hãy thử tiếp tục sau.', 502);
  }
  if (!pcm.byteLength || pcm.byteLength % 2) {
    throw new HttpError('SpeechifyAI trả về dữ liệu PCM không hợp lệ.', 502);
  }
  return pcm;
}
