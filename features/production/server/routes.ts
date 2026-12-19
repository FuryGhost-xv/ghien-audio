import { env } from 'cloudflare:workers';
import { z } from 'zod';
import type { ApiContext } from '../../../server/api-context';
import { HttpError, readJsonBody } from '../../../server/http';
import { requireSameOrigin } from '../../accounts/server/auth';
import { requireStaff } from '../../admin/server/access';
import { listProduction, readProductionAudio } from './studio';
import { translateToVietnamese, translationProviderStatus } from './translation';
import { createVoicePcm, speechProviderStatus } from './speech';
import { createWaveFile } from '../domain/text-chunks';
import { productionSourceLanguages, productionVoices } from '../types';

const generationSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('translate'),
    text: z.string().trim().min(1).max(6_000),
    sourceLanguage: z.enum(productionSourceLanguages),
    provider: z.enum(['groq', 'gemini']),
  }).strict(),
  z.object({
    action: z.literal('synthesize'),
    text: z.string().trim().min(1).max(1_000),
    voice: z.string().refine(value => productionVoices.some(voice => voice.id === value), 'Giọng đọc không hợp lệ.'),
  }).strict(),
]);

export async function productionRoutes(context: ApiContext): Promise<Response | undefined> {
  const { request, path, method, db, audio, url } = context;
  const audioPath = path.match(/^admin\/production\/([a-f0-9-]+)\/audio$/);
  if (audioPath && ['GET', 'HEAD'].includes(method)) {
    await requireStaff(db,true);
    return readProductionAudio(db, audio, request, audioPath[1]);
  }
  if (path !== 'admin/production') return;
  const user = await requireStaff(db);
  const translationProviders = translationProviderStatus({
    groqApiKey: env.GROQ_API_KEY,
    geminiApiKey: env.GEMINI_API_KEY,
  });
  const speechConfig = {
    azureSpeechKey: env.AZURE_SPEECH_KEY,
    azureSpeechRegion: env.AZURE_SPEECH_REGION,
    googleTtsApiKey: env.GOOGLE_TTS_API_KEY,
    geminiTtsApiKey: env.GEMINI_API_KEY,
    speechifyApiKey: env.SPEECHIFY_API_KEY,
  };
  const voiceProviders = speechProviderStatus(speechConfig);
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
  if (method === 'GET') {
    const projectId = url.searchParams.get('id') || undefined;
    if (projectId && user.role !== 'ADMIN') throw new HttpError('Tài khoản này chưa có quyền mở bản sản xuất cũ.',403);
    const result = user.role === 'ADMIN' ? await listProduction(db, projectId) : { legacyProjects: [] };
    return Response.json({ viewerId: user.id, ...result, voiceProviders, translationProviders }, { headers });
  }
  if (method === 'POST') {
    requireSameOrigin(request);
    const raw = await readJsonBody(request);
    const action = (raw as { action?: unknown } | null)?.action;
    if (typeof action === 'string' && ['create', 'translate_next', 'prepare_audio', 'voice_next', 'publish'].includes(action)) {
      throw new HttpError('Luồng sản xuất gắn với truyện đã ngừng hoạt động. Dùng Dịch hoặc Tạo giọng độc lập; kết quả mới chỉ lưu trong trình duyệt.', 410);
    }
    if (action === 'preview_gemini' || action === 'preview_speechify') {
      const input = z.discriminatedUnion('action', [
        z.object({ action: z.literal('preview_gemini') }).strict(),
        z.object({
          action: z.literal('preview_speechify'),
          voice: z.string().refine(value => productionVoices.some(item =>
            item.provider === 'speechify' && item.id === value,
          ), 'Giọng nghe mẫu không hợp lệ.').default('speechify:thanh-diep'),
        }).strict(),
      ]).parse(raw);
      const voice = input.action === 'preview_speechify' ? input.voice : 'gemini:Charon';
      const pcm = await createVoicePcm(speechConfig,
        'Xin chào. Đây là giọng đọc tiếng Việt trên Ghiền Audio. Chúc bạn có những phút giây nghe truyện vui vẻ.',
        voice);
      return new Response(createWaveFile([pcm]), { headers: { ...headers, 'Content-Type': 'audio/wav' } });
    }
    const input = generationSchema.parse(raw);
    if (input.action === 'translate') {
      const text = await translateToVietnamese({
        groqApiKey: env.GROQ_API_KEY,
        groqModel: env.GROQ_TRANSLATION_MODEL,
        geminiApiKey: env.GEMINI_API_KEY,
        geminiModel: env.GEMINI_TRANSLATION_MODEL,
      }, input.provider, input.text, input.sourceLanguage);
      return Response.json({ text }, { headers });
    }
    const pcm = await createVoicePcm(speechConfig, input.text, input.voice);
    return new Response(new Uint8Array(pcm), { headers: { ...headers, 'Content-Type': 'application/octet-stream' } });
  }
  return Response.json({ error: { message: 'Phương thức không được hỗ trợ.' } }, { status: 405 });
}
