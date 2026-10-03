import { z } from 'zod';
import { readCoverUpload, saveCover, syncCover } from './covers';
import { randomBytes } from 'node:crypto';
import {
  DomainError,
  uuidSchema,
  novelSchema,
  chapterImportSchema,
  progressSchema,
  previewSchema,
} from '@ghien-audio/core';
import { db } from './db';
import { handle, jsonBody, sameOrigin } from './http';
import {
  currentUser,
  requireStaff,
  createLogin,
  logout,
  listenerId,
  rateLimit,
  verifyPassword,
} from './auth';
import { chapterDto, publicNovel, studioDto, jobDto } from './dto';

export function route(request: Request) {
  return handle(async () => {
    const url = new URL(request.url),
      path = url.pathname.replace(/^\/api\//, '').replace(/\/$/, ''),
      method = request.method;
    if (method === 'POST') sameOrigin(request);
    if (path === 'health') return { status: 'ok', app: 'ghien-audio' };
    if (path === 'auth/session' && method === 'GET') {
      const user = await currentUser();
      return { user: user ? { id: user.id, email: user.email, role: user.role } : null };
    }
    if (path === 'auth/logout' && method === 'POST') {
      await logout();
      return { ok: true };
    }
    if (path === 'auth/login' && method === 'POST') {
      const { email, password } = z
        .object({
          email: z
            .string()
            .email()
            .max(254)
            .transform((v) => v.toLowerCase()),
          password: z.string().min(1).max(1024),
        })
        .parse(await jsonBody(request));
      await rateLimit(`login:${email}`, 8, 900);
      await rateLimit('login:global', 200, 900);
      const user = await db().getUserByEmail(email);
      // Use an equivalent expensive hash when an account is absent.
      const valid = verifyPassword(
        password,
        user?.passwordHash || `${'0'.repeat(32)}:${'0'.repeat(128)}`,
      );
      if (!user || !valid || user.disabled || !['ADMIN', 'EDITOR'].includes(user.role))
        throw new DomainError('LOGIN_FAILED', 'Email hoặc mật khẩu không đúng.', 401);
      await createLogin(user.id);
      return { user: { id: user.id, email: user.email, role: user.role } };
    }
    if (path === 'catalog' && method === 'GET')
      return {
        novels: (await db().getPublicCatalog(url.searchParams.get('q') || '')).map(publicNovel),
      };
    const novelMatch = path.match(/^novels\/([^/]+)$/);
    if (novelMatch && method === 'GET') {
      const detail = await db().getPublicNovel(novelMatch[1]!);
      return { novel: publicNovel(detail.novel), chapters: detail.chapters.map(chapterDto) };
    }
    if (path === 'progress') {
      const listener = await listenerId();
      if (method === 'POST') {
        await rateLimit(`progress:${listener}`, 120, 60);
        await db().saveProgress(listener, progressSchema.parse(await jsonBody(request)));
        return { ok: true };
      }
      const library = await db().getLibrary(listener);
      const novels = new Map((await db().getPublicCatalog()).map((n) => [n.id, n]));
      const items = await Promise.all(
        library.progress
          .filter((p) => novels.has(p.novelId))
          .map(async (p) => ({
            ...p,
            novel: publicNovel(novels.get(p.novelId)!),
            chapter: chapterDto(await db().getChapter(p.chapterId)),
          })),
      );
      return { items };
    }
    if (path === 'library') {
      const listener = await listenerId();
      if (method === 'POST') {
        await rateLimit(`library:${listener}`, 60, 60);
        const input = z
          .object({
            novelId: uuidSchema,
            kind: z.enum(['favorite', 'follow']).default('follow'),
            active: z.boolean(),
          })
          .parse(await jsonBody(request));
        if (input.kind === 'follow') await db().toggleFollow(listener, input.novelId, input.active);
        else {
          await db().getPublicNovel(input.novelId);
          if (input.active)
            await db().query(
              'INSERT INTO favorites(listener_id,novel_id) VALUES($1,$2) ON CONFLICT DO NOTHING',
              [listener, input.novelId],
            );
          else
            await db().query('DELETE FROM favorites WHERE listener_id=$1 AND novel_id=$2', [
              listener,
              input.novelId,
            ]);
        }
        return { ok: true };
      }
      const library = await db().getLibrary(listener);
      const ids = new Set(
        (
          await db().query<{ novel_id: string }>(
            'SELECT novel_id FROM favorites WHERE listener_id=$1',
            [listener],
          )
        ).rows.map((r) => r.novel_id),
      );
      return {
        following: library.following.map(publicNovel),
        favorites: (await db().getPublicCatalog()).filter((n) => ids.has(n.id)).map(publicNovel),
      };
    }
    if (!path.startsWith('admin/')) throw new DomainError('NOT_FOUND', 'Không tìm thấy API.', 404);
    const actor = await requireStaff();
    if (method === 'POST') await rateLimit(`admin:${actor.id}`, 120, 60);
    const coverMatch = path.match(/^admin\/novels\/([^/]+)\/cover$/);
    if (coverMatch && method === 'POST') {
      await requireStaff(true);
      const id=uuidSchema.parse(coverMatch[1]);
      await db().getNovel(id);
      if(request.headers.get('content-type')?.startsWith('application/json')) {
        const novel=await db().getNovel(id);
        if(!novel.coverUrl.startsWith('/api/media/covers/')) throw new DomainError('IMAGE_REQUIRED','Chưa có ảnh được tải lên.');
        return {coverUrl:novel.coverUrl,...await syncCover(id,novel.coverUrl.slice('/api/media/'.length))};
      }
      return saveCover(id,await readCoverUpload(request),actor.id);
    }
    if (path === 'admin/novels') {
      if (method === 'GET')
        return {
          novels: await Promise.all(
            (await db().listNovels()).map(async (novel) => ({
              ...novel,
              chapters: (await db().listChapters(novel.id)).map(chapterDto),
            })),
          ),
        };
      const input = z
        .object({ title: z.string(), sourceUrl: z.string().optional() })
        .passthrough()
        .parse(await jsonBody(request));
      const slug = String(
        input.slug ||
          input.title
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[đĐ]/g, 'd')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 120) ||
          'truyen',
      );
      const novel = await db().createNovel(
        novelSchema.parse({
          ...input,
          slug: input.slug ? slug : `${slug}-${randomBytes(3).toString('hex')}`,
          source: input.source ?? input.sourceUrl ?? '',
        }),
        actor.id,
      );
      return { novel };
    }
    if (path === 'admin/chapters' && method === 'POST') {
      const input = chapterImportSchema
        .extend({ novelId: uuidSchema })
        .parse(await jsonBody(request));
      return { chapter: chapterDto(await db().importChapter(input.novelId, input, actor.id)) };
    }
    if (path === 'admin/voices' && method === 'GET') return { voices: await db().listVoices() };
    if (path === 'admin/voice') {
      if (method === 'POST')
        return jobDto(
          await db().queuePreview(previewSchema.parse(await jsonBody(request)), actor.id),
        );
      const jobs = await db().listJobs();
      return {
        items: jobs.filter((j) => j.kind === 'PREVIEW').map(jobDto),
        voices: await db().listVoices(),
      };
    }
    if (path === 'admin/jobs') {
      if (method === 'GET') return { jobs: (await db().listJobs()).map(jobDto) };
      const input = z
        .object({ action: z.enum(['cancel', 'retry']), jobId: uuidSchema })
        .parse(await jsonBody(request));
      if (input.action === 'cancel') await db().cancelJob(input.jobId, actor.id);
      else await db().retryJob(input.jobId, actor.id);
      return { ok: true };
    }
    const studioMatch = path.match(/^admin\/studio\/([^/]+)$/);
    if (studioMatch) {
      const id = uuidSchema.parse(studioMatch[1]);
      if (method === 'GET') return studioDto(await db().getStudio(id));
      const input = z
        .object({
          action: z.enum([
            'translate',
            'save_text',
            'approve_text',
            'preview',
            'generate_audio',
            'regenerate_segment',
            'approve_audio',
            'publish',
          ]),
          text: z.string().max(200000).optional(),
          voiceId: z.preprocess((v) => (v === '' ? undefined : v), uuidSchema.optional()),
          speed: z.number().min(0.5).max(2).optional(),
          segmentId: uuidSchema.optional(),
        })
        .parse(await jsonBody(request));
      if (input.action === 'translate') return jobDto(await db().queueTranslation(id, actor.id));
      if (input.action === 'save_text')
        return studioDto(await db().saveEdit(id, input.text || '', actor.id));
      if (input.action === 'approve_text') return studioDto(await db().approveText(id, actor.id));
      if (input.action === 'preview') {
        const studio = await db().getStudio(id);
        return jobDto(
          await db().queuePreview(
            {
              text: input.text || studio.approvedText,
              voiceId: uuidSchema.parse(input.voiceId),
              speed: input.speed,
              novelId: studio.novel.id,
            },
            actor.id,
          ),
        );
      }
      if (input.action === 'generate_audio')
        return jobDto(
          await db().queueAudio(
            id,
            { voiceId: uuidSchema.parse(input.voiceId), speed: input.speed },
            actor.id,
          ),
        );
      if (input.action === 'regenerate_segment') {
        const studio = await db().getStudio(id);
        if (!studio.segments.some((s) => s.id === input.segmentId))
          throw new DomainError('NOT_FOUND', 'Đoạn audio không thuộc chương này.', 404);
        return jobDto(
          await db().regenerateSegment(
            uuidSchema.parse(input.segmentId),
            { text: input.text, voiceId: input.voiceId, speed: input.speed },
            actor.id,
          ),
        );
      }
      if (input.action === 'approve_audio') return studioDto(await db().approveAudio(id, actor.id));
      if (input.action === 'publish') {
        await requireStaff(true);
        return { chapter: chapterDto(await db().publish(id, actor.id)) };
      }
    }
    throw new DomainError('NOT_FOUND', 'Không tìm thấy API.', 404);
  });
}
