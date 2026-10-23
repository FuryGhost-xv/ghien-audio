import { HttpError } from '../../../server/http';

type OpenAiConfig = {
  apiKey?: string;
  translationModel?: string;
  ttsModel?: string;
  fetcher?: typeof fetch;
};

async function openAi(config: OpenAiConfig, path: string, body: unknown) {
  if (!config.apiKey) throw new HttpError('Chưa cấu hình OpenAI API cho website.', 409);
  const response = await (config.fetcher || fetch)('https://api.openai.com/v1/' + path, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + config.apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new HttpError(detail?.error?.message || 'Dịch vụ AI chưa thể xử lý yêu cầu.', 502);
  }
  return response;
}

export async function translateToVietnamese(config: OpenAiConfig, source: string, sourceLanguage: string) {
  const response = await openAi(config, 'responses', {
    model: config.translationModel || 'gpt-5-mini',
    instructions: 'Bạn là biên dịch viên truyện. Dịch chính xác sang tiếng Việt tự nhiên, giữ nguyên tên riêng, ngắt đoạn và ý nghĩa. Chỉ trả về bản dịch, không giải thích.',
    input: `Ngôn ngữ nguồn: ${sourceLanguage}\n\n${source}`,
  });
  const data = await response.json() as {
    output_text?: string;
    output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
  };
  const text = data.output_text
    || data.output?.flatMap(item => item.content || []).find(item => item.type === 'output_text')?.text;
  if (!text?.trim()) throw new HttpError('Dịch vụ AI không trả về bản dịch.', 502);
  return text.trim();
}

export async function createVoicePcm(config: OpenAiConfig, input: string, voice: string, instructions: string) {
  const response = await openAi(config, 'audio/speech', {
    model: config.ttsModel || 'gpt-4o-mini-tts',
    voice,
    input,
    response_format: 'pcm',
    ...(instructions ? { instructions } : {}),
  });
  return new Uint8Array(await response.arrayBuffer());
}

export type { OpenAiConfig };
