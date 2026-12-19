import { HttpError } from '../../../server/http';
import { productionVoices, speechProviderLabels, type SpeechProviderStatus } from '../types';

export type SpeechConfig = {
  azureSpeechKey?: string;
  azureSpeechRegion?: string;
  googleTtsApiKey?: string;
  geminiTtsApiKey?: string;
  speechifyApiKey?: string;
  fetcher?: typeof fetch;
};

const azureRegion = /^[a-z0-9-]{1,40}$/;

export function speechProviderStatus(config: SpeechConfig): SpeechProviderStatus {
  return {
    azure: Boolean(config.azureSpeechKey?.trim() && azureRegion.test(config.azureSpeechRegion || '')),
    google: Boolean(config.googleTtsApiKey?.trim()),
    gemini: Boolean(config.geminiTtsApiKey?.trim()),
    speechify: Boolean(config.speechifyApiKey?.trim()),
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
      ...init, redirect: 'manual', signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new HttpError(`Không kết nối được ${label} hoặc yêu cầu đã quá thời gian. Hãy thử tiếp tục sau.`, 502);
  }
  if (response.ok) return response;
  if (response.status === 400) {
    const body = await response.json().catch(() => null) as {
      error?: { status?: string; message?: string; details?: Array<{ reason?: string }> };
    } | null;
    const message = typeof body?.error?.message === 'string' ? body.error.message : '';
    const invalidKey = Array.isArray(body?.error?.details) && body.error.details.some(item =>
      ['API_KEY_INVALID', 'API_KEY_EXPIRED'].includes(item?.reason || ''));
    if (invalidKey || /API key not valid|API key expired/i.test(message)) {
      throw new HttpError(`${label}: khóa API không hợp lệ hoặc đã hết hiệu lực. Hãy kiểm tra lại khóa của dịch vụ.`, 409);
    }
    if (/User location is not supported|free tier is not available in your country/i.test(message)) {
      throw new HttpError(`${label} chưa hỗ trợ vị trí máy chủ hiện tại với gói đang dùng.`, 409);
    }
    if (['INVALID_ARGUMENT', 'FAILED_PRECONDITION'].includes(body?.error?.status || '') && message) {
      const hint = [config.azureSpeechKey, config.googleTtsApiKey, config.geminiTtsApiKey, config.speechifyApiKey]
        .reduce<string>((text, key) => key ? text.replaceAll(key, '[đã ẩn]') : text, message)
        .replace(/[A-Za-z0-9_.+=\/-]{20,}/g, '[đã ẩn]').slice(0, 300);
      throw new HttpError(`${label}: ${hint}`, 502);
    }
  }
  if (response.status === 429) {
    throw new HttpError(`${label} đang giới hạn yêu cầu hoặc đã hết hạn mức. Kiểm tra tài khoản rồi thử tiếp tục sau.`, 429);
  }
  if (response.status === 402) {
    throw new HttpError(`${label} đã hết số dư hoặc hạn mức của gói đang dùng. Kiểm tra hạn mức trước khi tiếp tục.`, 402);
  }
  if ([401, 403].includes(response.status)) {
    throw new HttpError(`${label} từ chối truy cập. Kiểm tra khóa API, quyền sử dụng và hạn mức dịch vụ.`, 502);
  }
  throw new HttpError(`${label} chưa thể tạo audio (HTTP ${response.status}). Hãy kiểm tra cấu hình và thử lại.`, 502);
}

// WAV providers include RIFF headers; data need not start at byte 44.
function wavePcm(encoded: string, label: string, allowStreamingSize = false) {
  const wave = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
  const invalid = () => new HttpError(`${label} trả về WAV không hợp lệ hoặc không phải PCM mono 16 bit 24 kHz.`, 502);
  const view = new DataView(wave.buffer, wave.byteOffset, wave.byteLength);
  const text = (start: number, end: number) => new TextDecoder().decode(wave.subarray(start, end));
  if (wave.length < 12 || text(0, 4) !== 'RIFF' || text(8, 12) !== 'WAVE') throw invalid();
  // Speechify uses 0xffffffff for lengths not known when streaming starts.
  const streamingSize = allowStreamingSize && view.getUint32(4, true) === 0xffffffff;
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
  const label = speechProviderLabels[voice.provider];
  if (!speechProviderStatus(config)[voice.provider]) {
    const required = {
      azure: 'AZURE_SPEECH_KEY và AZURE_SPEECH_REGION',
      google: 'GOOGLE_TTS_API_KEY',
      gemini: 'GEMINI_API_KEY',
      speechify: 'SPEECHIFY_API_KEY',
    }[voice.provider];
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
  } else if (voice.provider === 'speechify') {
    if (!input.trim() || [...input].length > 2_000) {
      throw new HttpError('SpeechifyAI nhận từ 1 đến 2.000 ký tự mỗi đoạn.', 400);
    }
    const response = await requestSpeech(config, 'https://api.speechify.ai/v1/audio/speech', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.speechifyApiKey}`,
        'Content-Type': 'application/json', 'Speechify-Version': '2026-09-30',
      },
      body: JSON.stringify({
        input: `<speak>${escapeXml(input)}</speak>`,
        voice_id: voice.name, model: 'simba-3.5', language: 'vi-VN', output_format: 'wav_24000',
      }),
    }, label);
    try {
      const result = await response.json() as { audio_data?: string; audio_format?: string; output_format?: string };
      if (result.audio_format !== 'wav'
        || (result.output_format !== undefined && result.output_format !== 'wav_24000')
        || typeof result.audio_data !== 'string' || !result.audio_data) throw new Error('Missing WAV');
      pcm = wavePcm(result.audio_data, label, true);
    } catch {
      throw new HttpError('SpeechifyAI chưa trả về WAV mono 16 bit 24 kHz hợp lệ. Hãy thử tiếp tục sau.', 502);
    }
  } else if (voice.provider === 'gemini') {
    const response = await requestSpeech(config,
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent', {
        method: 'POST',
        headers: { 'x-goog-api-key': config.geminiTtsApiKey!, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{
            text: input,
            speechMetadata: { style: 'Đọc nguyên văn bằng tiếng Việt, rõ ràng, nhịp vừa phải, phù hợp kể chuyện.' },
          }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice.name } } },
          },
        }),
      }, label);
    try {
      const result = await response.json() as {
        candidates?: Array<{ finishReason?: string; content?: { parts?: Array<{
          inlineData?: { mimeType?: string; data?: string };
        }> } }>;
      };
      const candidate = result.candidates?.[0];
      const parts = candidate?.content?.parts?.filter(part => part.inlineData);
      const audio = parts?.[0]?.inlineData;
      if (candidate?.finishReason !== 'STOP' || parts?.length !== 1
        || audio?.mimeType?.split(';')[0].toLowerCase() !== 'audio/wav'
        || typeof audio.data !== 'string' || !audio.data) throw new Error('Incomplete audio');
      pcm = wavePcm(audio.data, label);
    } catch {
      throw new HttpError('Gemini TTS chưa trả về audio WAV hoàn chỉnh, hợp lệ. Hãy thử tiếp tục sau.', 502);
    }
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
      pcm = wavePcm(result.audioContent, label);
    } catch {
      throw new HttpError('Google Cloud TTS trả về audio WAV không hợp lệ.', 502);
    }
  }
  if (!pcm.byteLength || pcm.byteLength % 2) {
    throw new HttpError(`${label} trả về dữ liệu PCM không hợp lệ.`, 502);
  }
  return pcm;
}
