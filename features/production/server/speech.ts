import { HttpError } from '../../../server/http';
import { productionVoices, speechProviderLabels, type SpeechProviderStatus } from '../types';

export type SpeechConfig = {
  azureSpeechKey?: string;
  azureSpeechRegion?: string;
  googleTtsApiKey?: string;
  fetcher?: typeof fetch;
};

const azureRegion = /^[a-z0-9-]{1,40}$/;

export function speechProviderStatus(config: SpeechConfig): SpeechProviderStatus {
  return {
    azure: Boolean(config.azureSpeechKey?.trim() && azureRegion.test(config.azureSpeechRegion || '')),
    google: Boolean(config.googleTtsApiKey?.trim()),
  };
}

function escapeXml(text: string) {
  return text.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
  })[character]!);
}

async function requestSpeech(config: SpeechConfig, url: string, init: RequestInit, label: string) {
  let response: Response;
  try {
    response = await (config.fetcher || fetch)(url, {
      ...init, redirect: 'error', signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new HttpError(`Không kết nối được ${label} hoặc yêu cầu đã quá thời gian. Hãy thử tiếp tục sau.`, 502);
  }
  if (response.ok) return response;
  if (response.status === 429) {
    throw new HttpError(`${label} đang giới hạn yêu cầu hoặc đã hết hạn mức. Kiểm tra tài khoản rồi thử tiếp tục sau.`, 429);
  }
  if ([401, 403].includes(response.status)) {
    throw new HttpError(`${label} từ chối truy cập. Kiểm tra khóa API, quyền sử dụng và hạn mức dịch vụ.`, 502);
  }
  throw new HttpError(`${label} chưa thể tạo audio (HTTP ${response.status}). Hãy kiểm tra cấu hình và thử lại.`, 502);
}

// Google LINEAR16 includes a WAV container. Read chunks, because the data need not start at byte 44.
function wavePcm(wave: Uint8Array) {
  const invalid = () => new HttpError('Google Cloud TTS trả về WAV không hợp lệ hoặc không phải PCM mono 16 bit 24 kHz.', 502);
  const view = new DataView(wave.buffer, wave.byteOffset, wave.byteLength);
  const text = (start: number, end: number) => new TextDecoder().decode(wave.subarray(start, end));
  if (wave.length < 12 || text(0, 4) !== 'RIFF' || text(8, 12) !== 'WAVE') throw invalid();
  const end = view.getUint32(4, true) + 8;
  if (end !== wave.length) throw invalid();
  let validFormat = false;
  let pcm: Uint8Array | undefined;
  let offset = 12;
  while (offset + 8 <= end) {
    const kind = text(offset, offset + 4);
    const length = view.getUint32(offset + 4, true);
    const start = offset + 8;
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
  const label = speechProviderLabels[voice.provider];
  if (!speechProviderStatus(config)[voice.provider]) {
    const required = voice.provider === 'azure' ? 'AZURE_SPEECH_KEY và AZURE_SPEECH_REGION' : 'GOOGLE_TTS_API_KEY';
    throw new HttpError(`Chưa cấu hình ${required} cho ${label}.`, 409);
  }
  let pcm: Uint8Array;
  if (voice.provider === 'azure') {
    const response = await requestSpeech(
      config, `https://${config.azureSpeechRegion}.tts.speech.microsoft.com/cognitiveservices/v1`, {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': config.azureSpeechKey!,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'raw-24khz-16bit-mono-pcm',
          'User-Agent': 'ghien-audio',
        },
        body: `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="vi-VN"><voice name="${voice.name}">${escapeXml(input)}</voice></speak>`,
      }, label,
    );
    pcm = new Uint8Array(await response.arrayBuffer());
  } else {
    if (new TextEncoder().encode(input).length > 5_000) {
      throw new HttpError('Đoạn văn vượt giới hạn 5.000 byte của Google Cloud TTS.', 400);
    }
    const response = await requestSpeech(config, 'https://texttospeech.googleapis.com/v1/text:synthesize', {
      method: 'POST',
      headers: { 'x-goog-api-key': config.googleTtsApiKey!, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: { text: input },
        voice: { languageCode: 'vi-VN', name: voice.name },
        audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24_000 },
      }),
    }, label);
    try {
      const result = await response.json() as { audioContent?: string };
      if (typeof result.audioContent !== 'string' || !result.audioContent) throw new Error('Missing audio');
      pcm = wavePcm(Uint8Array.from(atob(result.audioContent), character => character.charCodeAt(0)));
    } catch {
      throw new HttpError('Google Cloud TTS trả về audio WAV không hợp lệ.', 502);
    }
  }
  if (!pcm.byteLength || pcm.byteLength % 2) {
    throw new HttpError(`${label} trả về dữ liệu PCM không hợp lệ.`, 502);
  }
  return pcm;
}
