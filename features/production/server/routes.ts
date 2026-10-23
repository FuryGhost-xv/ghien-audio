import { env } from 'cloudflare:workers';
import type { ApiContext } from '../../../server/api-context';
import { readJsonBody } from '../../../server/http';
import { requireSameOrigin } from '../../accounts/server/auth';
import { requireAdmin } from '../../admin/server/admin';
import { listProduction, productionAction, readProductionAudio } from './studio';

export async function productionRoutes(context: ApiContext): Promise<Response | undefined> {
  const { request, path, method, db, audio, url } = context;
  const audioPath = path.match(/^admin\/production\/([a-f0-9-]+)\/audio$/);
  if (audioPath && ['GET', 'HEAD'].includes(method)) {
    await requireAdmin(db);
    return readProductionAudio(db, audio, request, audioPath[1]);
  }
  if (path !== 'admin/production') return;
  const user = await requireAdmin(db);
  const configured = Boolean(env.OPENAI_API_KEY);
  const headers = { 'Cache-Control': 'private, no-store' };
  if (method === 'GET') {
    const result = await listProduction(db, url.searchParams.get('id') || undefined);
    return Response.json({ ...result, configured }, { headers });
  }
  if (method === 'POST') {
    requireSameOrigin(request);
    const result = await productionAction(db, audio, user, await readJsonBody(request), {
      apiKey: env.OPENAI_API_KEY,
      translationModel: env.OPENAI_TRANSLATION_MODEL,
      ttsModel: env.OPENAI_TTS_MODEL,
    });
    return Response.json({ ...result, configured }, { headers });
  }
  return Response.json({ error: { message: 'Phương thức không được hỗ trợ.' } }, { status: 405 });
}
