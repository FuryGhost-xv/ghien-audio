import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { handleApiRequest } from '../../server/api';
import type { ProductionProject } from '../../features/production/types';
import { request, runtime } from '../support/runtime';
import { createBucket, createDatabase, NOVEL, seedNovel, seedUser, signIn, USER_A, USER_B } from '../support/storage';

let store: ReturnType<typeof createDatabase>, storage: ReturnType<typeof createBucket>;
beforeEach(() => {
  store = createDatabase(); storage = createBucket();
  Object.assign(runtime.env, { DB: store.db, BUCKET: storage.bucket });
  seedNovel(store.sql); seedUser(store.sql, USER_A, 'ADMIN'); seedUser(store.sql, USER_B);
  signIn(store.sql);
});
afterEach(() => store.close());

const post = (data: unknown, headers: Record<string, string> = {}) => handleApiRequest(request('admin/production', 'POST', data, headers));
const create = () => post({
  action: 'create', novelId: NOVEL, chapterNumber: 2, title: 'Chương API', sourceLanguage: 'Tiếng Trung', sourceText: 'Nội dung nguồn.',
});

describe('A-PRODUCTION: quyền quản trị, cấu hình và chặn gọi dịch vụ chưa sẵn sàng', () => {
  it('yêu cầu tài khoản quản trị cho cả nội dung nguồn và audio nghe thử', async () => {
    const paths = ['admin/production', 'admin/production/20000000-0000-4000-8000-000000000001/audio'];
    runtime.cookies.clear();
    for (const path of paths) expect((await handleApiRequest(request(path))).status).toBe(401);
    expect((await create()).status).toBe(401);
    signIn(store.sql, USER_B);
    for (const path of paths) expect((await handleApiRequest(request(path))).status).toBe(403);
    expect((await create()).status).toBe(403);
    expect(store.sql.prepare('SELECT COUNT(*) n FROM production_projects').get()?.n).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('chặn POST khác origin hoặc sec-fetch-site cross-site trước khi lưu', async () => {
    expect((await post({ action: 'create' }, { origin: 'https://evil.invalid' })).status).toBe(403);
    expect((await post({ action: 'create' }, { 'sec-fetch-site': 'cross-site' })).status).toBe(403);
    expect(store.sql.prepare('SELECT COUNT(*) n FROM production_projects').get()?.n).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('trả trạng thái từng dịch vụ nhưng không trả khóa qua GET hoặc POST', async () => {
    Object.assign(runtime.env, {
      AZURE_SPEECH_KEY: 'azure-private-fixture', AZURE_SPEECH_REGION: 'southeastasia',
      GOOGLE_TTS_API_KEY: 'google-private-fixture', GROQ_API_KEY: 'groq-private-fixture',
    });
    const listed = await handleApiRequest(request('admin/production'));
    expect(listed.headers.get('cache-control')).toBe('private, no-store');
    const listText = await listed.text(), list = JSON.parse(listText);
    expect(list.voiceProviders).toEqual({ azure: true, google: true });
    expect(list.translationProviders).toEqual({ groq: true, gemini: false });
    expect(list.voiceConfigured).toBeUndefined();
    const created = await create(), createText = await created.text(), body = JSON.parse(createText);
    expect(created.status).toBe(200); expect(body.voiceProviders).toEqual({ azure: true, google: true });
    expect(created.headers.get('cache-control')).toBe('private, no-store');
    for (const secret of ['azure-private-fixture', 'google-private-fixture', 'groq-private-fixture']) {
      expect(listText).not.toContain(secret); expect(createText).not.toContain(secret);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('Azure có key nhưng region sai vẫn báo chưa sẵn sàng', async () => {
    Object.assign(runtime.env, { AZURE_SPEECH_KEY: 'key', AZURE_SPEECH_REGION: 'evil.invalid/path', GOOGLE_TTS_API_KEY: 'key' });
    const response = await handleApiRequest(request('admin/production'));
    expect(await response.json()).toMatchObject({ voiceProviders: { azure: false, google: true } });
  });

  it('gọi trực tiếp API vẫn không dùng khóa Google để tạo giọng Azure', async () => {
    runtime.env.GOOGLE_TTS_API_KEY = 'google-test-only';
    const created = await create(), { project } = await created.json() as { project: ProductionProject };
    const prepared = await post({ action: 'prepare_audio', projectId: project.id, translatedText: 'Bản dịch.', voice: 'azure:vi-VN-NamMinhNeural' });
    expect(prepared.status).toBe(200);
    const failed = await post({ action: 'voice_next', projectId: project.id });
    expect(failed.status).toBe(409); expect(fetch).not.toHaveBeenCalled();
    expect(storage.objects.size).toBe(0);
    expect(store.sql.prepare('SELECT status,voice FROM production_projects WHERE id=?').get(project.id)).toMatchObject({ status: 'FAILED', voice: 'azure:vi-VN-NamMinhNeural' });
    expect(store.sql.prepare('SELECT status FROM production_audio_parts WHERE project_id=?').get(project.id)?.status).toBe('PENDING');
  });

  it('từ chối giọng không thuộc danh sách dù bỏ qua UI', async () => {
    const created = await create(), { project } = await created.json() as { project: ProductionProject };
    const response = await post({ action: 'prepare_audio', projectId: project.id, translatedText: 'Bản dịch.', voice: 'google:en-US-Wavenet-A' });
    expect(response.status).toBe(400); expect(fetch).not.toHaveBeenCalled();
    expect(store.sql.prepare('SELECT COUNT(*) n FROM production_audio_parts WHERE project_id=?').get(project.id)?.n).toBe(0);
  });
});
