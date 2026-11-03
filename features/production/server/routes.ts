import { env } from 'cloudflare:workers';
import type { ApiContext } from '../../../server/api-context';
import { readJsonBody } from '../../../server/http';
import { requireSameOrigin } from '../../accounts/server/auth';
import { requireAdmin } from '../../admin/server/admin';
import { listProduction, productionAction, readProductionAudio } from './studio';
import { translationProviderStatus } from './translation';
import { speechProviderStatus } from './speech';

export async function productionRoutes(context: ApiContext): Promise<Response | undefined> {
  const { request, path, method, db, audio, url } = context;
  const audioPath = path.match(/^admin\/production\/([a-f0-9-]+)\/audio$/);
  if (audioPath && ['GET', 'HEAD'].includes(method)) {
    await requireAdmin(db);
    return readProductionAudio(db, audio, request, audioPath[1]);
  }
  if (path !== 'admin/production') return;
  const user = await requireAdmin(db);
  const translationProviders = translationProviderStatus({
    groqApiKey: env.GROQ_API_KEY,
    geminiApiKey: env.GEMINI_API_KEY,
  });
  const configured = translationProviders.groq || translationProviders.gemini;
  const speechConfig = {
    azureSpeechKey: env.AZURE_SPEECH_KEY,
    azureSpeechRegion: env.AZURE_SPEECH_REGION,
    googleTtsApiKey: env.GOOGLE_TTS_API_KEY,
  };
  const voiceProviders = speechProviderStatus(speechConfig);
  const headers = { 'Cache-Control': 'private, no-store' };
  if (method === 'GET') {
    const result = await listProduction(db, url.searchParams.get('id') || undefined);
    return Response.json({ ...result, configured, voiceProviders, translationProviders }, { headers });
  }
  if (method === 'POST') {
    requireSameOrigin(request);
    const result = await productionAction(db, audio, user, await readJsonBody(request), {
      ...speechConfig,
      groqApiKey: env.GROQ_API_KEY,
      groqModel: env.GROQ_TRANSLATION_MODEL,
      geminiApiKey: env.GEMINI_API_KEY,
      geminiModel: env.GEMINI_TRANSLATION_MODEL,
    });
    return Response.json({ ...result, configured, voiceProviders }, { headers });
  }
  return Response.json({ error: { message: 'Phương thức không được hỗ trợ.' } }, { status: 405 });
}
