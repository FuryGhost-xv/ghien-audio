import { invalidateHomeSnapshot } from '../features/catalog/server/home-snapshot-cache';
import { readContactSettings } from '../features/contact/server/contact-settings';
import { z } from 'zod';
import { catalogStore } from '../db/storage';
import { ensureCompactData } from '../db/compact-data';
import { healthResponse } from './health';
import { HttpError } from './http';
import { AuthError } from '../features/accounts/server/auth-error';
import { CollectionError } from '../features/library/server/collections';
import { publishingRoutes } from '../features/publishing/server/routes';
import { adminRoutes } from '../features/admin/server/routes';
import { productionRoutes } from '../features/production/server/routes';
import { accountsRoutes } from '../features/accounts/server/routes';
import { chapterReportRoutes } from '../features/chapter-reports/server/routes';
import { commentsRoutes } from '../features/comments/server/routes';
import { mediaRoutes } from '../features/novels/server/media';
import { catalogRoutes } from '../features/catalog/server/routes';
import { novelsRoutes } from '../features/novels/server/routes';
import { listeningRoutes } from '../features/listening/server/routes';
import { libraryRoutes } from '../features/library/server/routes';

/** HTTP boundary: initialization, endpoint dispatch and uniform failure responses. */
export async function handleApiRequest(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url), path = url.pathname.slice(5), method = request.method;
    if (path === 'health') {
      if (!['GET', 'HEAD'].includes(method)) throw new HttpError('Method not allowed', 405);
      return healthResponse(catalogStore, method === 'HEAD');
    }
    const { db, audio } = catalogStore();
    if (path === 'contact') {
      if (method !== 'GET') throw new HttpError('Method not allowed', 405);
      const { config } = await readContactSettings(db);
      return Response.json({ config }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const context = { request, url, path, method, db, audio };
    const production = await productionRoutes(context);
    if (production) return production;
    await ensureCompactData(db);
    for (const handler of [publishingRoutes, adminRoutes]) {
      const response = await handler(context);
      if (response) {
        if (!['GET', 'HEAD'].includes(method) && response.ok && path !== 'chapter-reports' && path !== 'admin/chapter-reports') await invalidateHomeSnapshot();
        return response;
      }
    }
    if(!['GET','HEAD','POST'].includes(method))throw new HttpError('Method not allowed',405);
    if(method==='POST'&&request.headers.get('origin')!==url.origin)throw new HttpError('Nguồn yêu cầu không hợp lệ.',403);
    for (const handler of [accountsRoutes, chapterReportRoutes, commentsRoutes, mediaRoutes, catalogRoutes, novelsRoutes, listeningRoutes, libraryRoutes]) {
      const response = await handler(context);
      if (response) {
        if (!['GET', 'HEAD'].includes(method) && response.ok && path !== 'chapter-reports' && path !== 'admin/chapter-reports') await invalidateHomeSnapshot();
        return response;
      }
    }
    throw new HttpError('Không tìm thấy API.', 404);
  } catch (error) {
    if (request.body && !request.bodyUsed) {
      const rejected = request.body.getReader();
      let discarded = 0;
      try {
        while (true) {
          const part = await rejected.read();
          if (part.done) break;
          discarded += part.value.byteLength;
          if (discarded > 2 * 1024 * 1024) { await rejected.cancel(); break; }
        }
      } catch {} finally { rejected.releaseLock(); }
    }
    const status = error instanceof HttpError || error instanceof CollectionError || error instanceof AuthError
      ? error.status : error instanceof z.ZodError ? 400 : 503;
    if (status === 503) console.error('catalog.request_failed', error instanceof Error ? error.message : 'Unknown');
    const message = status === 503 && !(error instanceof AuthError)
      ? 'Thư viện tạm thời chưa sẵn sàng. Vui lòng thử lại.'
      : error instanceof Error ? error.message : 'Yêu cầu không hợp lệ.';
    return Response.json({ error: { message } }, { status, headers: { 'Cache-Control': 'no-store' } });
  }
}
