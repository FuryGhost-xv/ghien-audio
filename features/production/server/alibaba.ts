import { HttpError } from '../../../server/http';

type AlibabaAiConfig = {
  apiKey?: string;
  baseUrl?: string;
  translationModel?: string;
  ttsModel?: string;
  ttsVoice?: string;
  fetcher?: typeof fetch;
};

function configuredBaseUrl(config: AlibabaAiConfig) {
  if (!config.apiKey || !config.baseUrl) {
    throw new HttpError('Chưa cấu hình Alibaba Model Studio cho website.', 409);
  }
  const url = new URL(config.baseUrl);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.aliyuncs.com')) {
    throw new HttpError('Địa chỉ Alibaba Model Studio không hợp lệ.', 409);
  }
  return url.toString().replace(/\/$/, '');
}

async function postJson(config: AlibabaAiConfig, path: string, body: unknown) {
  const response = await (config.fetcher || fetch)(configuredBaseUrl(config) + path, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + config.apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => null) as {
      message?: string;
      error?: { message?: string };
    } | null;
    throw new HttpError(
      detail?.error?.message || detail?.message || 'Dịch vụ Qwen/CosyVoice chưa thể xử lý yêu cầu.',
      502,
    );
  }
  return response;
}

export async function translateToVietnamese(
  config: AlibabaAiConfig,
  source: string,
  sourceLanguage: string,
) {
  const response = await postJson(config, '/compatible-mode/v1/chat/completions', {
    model: config.translationModel || 'qwen-plus',
    messages: [
      {
        role: 'system',
        content: 'Bạn là biên dịch viên truyện. Dịch chính xác sang tiếng Việt tự nhiên, giữ nguyên tên riêng, ngắt đoạn và ý nghĩa. Chỉ trả về bản dịch, không giải thích.',
      },
      { role: 'user', content: `Ngôn ngữ nguồn: ${sourceLanguage}\n\n${source}` },
    ],
    temperature: 0.2,
  });
  const data = await response.json() as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content;
  if (!text?.trim()) throw new HttpError('Qwen không trả về bản dịch.', 502);
  return text.trim();
}

function checkedAudioUrl(value: string | undefined) {
  if (!value) throw new HttpError('CosyVoice không trả về tệp audio.', 502);
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.endsWith('.aliyuncs.com')) {
    throw new HttpError('CosyVoice trả về địa chỉ audio không hợp lệ.', 502);
  }
  return url;
}

export async function createVoicePcm(
  config: AlibabaAiConfig,
  input: string,
  _voice: string,
  instructions: string,
) {
  if (!config.ttsVoice) throw new HttpError('Chưa cấu hình giọng CosyVoice tiếng Việt.', 409);
  const response = await postJson(config, '/api/v1/services/audio/tts/SpeechSynthesizer', {
    model: config.ttsModel || 'cosyvoice-v3.5-flash',
    input: {
      text: input,
      voice: config.ttsVoice,
      format: 'pcm',
      sample_rate: 24_000,
      language_hints: ['vi'],
      ...(instructions ? { instruction: instructions } : {}),
    },
  });
  const data = await response.json() as {
    output?: { audio?: { url?: string } };
  };
  const audioResponse = await (config.fetcher || fetch)(checkedAudioUrl(data.output?.audio?.url));
  if (!audioResponse.ok) throw new HttpError('Không tải được audio do CosyVoice tạo.', 502);
  return new Uint8Array(await audioResponse.arrayBuffer());
}

export type { AlibabaAiConfig };
