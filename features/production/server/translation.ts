import { HttpError } from '../../../server/http';
import type { TranslationProvider } from '../types';

export type TranslationConfig = {
  groqApiKey?: string;
  groqModel?: string;
  geminiApiKey?: string;
  geminiModel?: string;
  fetcher?: typeof fetch;
};

const providers = {
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'qwen/qwen3.8-27b',
    name: 'Qwen 3.8 qua Groq',
  },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-3.8-flash',
    name: 'Gemini 3.8 Flash',
  },
} as const;

export function translationProviderStatus(config: TranslationConfig) {
  return {
    groq: Boolean(config.groqApiKey),
    gemini: Boolean(config.geminiApiKey),
  };
}

function providerConfig(config: TranslationConfig, provider: TranslationProvider) {
  const definition = providers[provider];
  const apiKey = provider === 'groq' ? config.groqApiKey : config.geminiApiKey;
  const model = provider === 'groq' ? config.groqModel : config.geminiModel;
  if (!apiKey) throw new HttpError(`Chưa cấu hình ${definition.name} cho website.`, 409);
  return { apiKey, model: model || definition.defaultModel, ...definition };
}

export async function translateToVietnamese(
  config: TranslationConfig,
  provider: TranslationProvider,
  source: string,
  sourceLanguage: string,
) {
  const selected = providerConfig(config, provider);
  const response = await (config.fetcher || fetch)(selected.baseUrl + '/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + selected.apiKey,
      'Content-Type': 'application/json',
      ...(provider === 'gemini' ? { 'x-goog-api-client': 'ghien-audio/1.0' } : {}),
    },
    body: JSON.stringify({
      model: selected.model,
      messages: [
        {
          role: 'system',
          content: 'Bạn là biên dịch viên truyện. Dịch chính xác sang tiếng Việt tự nhiên, giữ nhất quán tên riêng, cách xưng hô, ngắt đoạn và ý nghĩa. Chỉ trả về bản dịch, không giải thích.',
        },
        { role: 'user', content: `Ngôn ngữ nguồn: ${sourceLanguage}\n\n${source}` },
      ],
      temperature: 0.2,
    }),
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => null) as {
      message?: string;
      error?: { message?: string };
    } | null;
    throw new HttpError(
      detail?.error?.message || detail?.message || `${selected.name} chưa thể xử lý yêu cầu.`,
      502,
    );
  }
  const data = await response.json() as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content;
  if (!text?.trim()) throw new HttpError(`${selected.name} không trả về bản dịch.`, 502);
  return text.trim();
}
