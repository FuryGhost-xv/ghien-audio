import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleApiRequest } from '../../server/api';
import { createWaveFile, splitProductionText } from '../../features/production/domain/text-chunks';
import { productionSourceLanguages } from '../../features/production/types';
import { request, runtime } from '../support/runtime';
import { createBucket, createDatabase, NOVEL, seedChapter, seedNovel, seedUser, signIn, USER_A, USER_B } from '../support/storage';

let store: ReturnType<typeof createDatabase>, storage: ReturnType<typeof createBucket>;
const projectId = '40000000-0000-4000-8000-000000000001';
const legacyKey = 'legacy/ready.wav';
const wave = createWaveFile([new Uint8Array([1, 2, 3, 4])]);
const tables = ['production_projects', 'production_chunks', 'production_audio_parts', 'novels', 'chapters', 'admin_audit', 'site_settings'];

beforeEach(() => {
  store = createDatabase(); storage = createBucket();
  Object.assign(runtime.env, { DB: store.db, BUCKET: storage.bucket });
  seedNovel(store.sql); seedChapter(store.sql); seedUser(store.sql, USER_A, 'ADMIN'); seedUser(store.sql, USER_B);
  signIn(store.sql);
  store.sql.prepare(`INSERT INTO production_projects(id,novel_id,chapter_id,chapter_number,title,source_language,source_text,translated_text,status,audio_key,created_by,created_at,updated_at)
    VALUES(?,?,'50000000-0000-4000-8000-000000000001',2,'Audio cũ','Tiếng Anh','Old source','Bản dịch cũ','AUDIO_READY',?,?,'2026-01-01','2026-01-01')`).run(projectId, NOVEL, legacyKey, USER_A);
  store.sql.prepare("INSERT INTO production_chunks(project_id,position,source_text,status) VALUES(?,0,'Old source','DONE')").run(projectId);
  store.sql.prepare("INSERT INTO production_audio_parts(project_id,position,text,status) VALUES(?,0,'Bản dịch cũ','DONE')").run(projectId);
  storage.objects.set(legacyKey, { bytes: wave });
  vi.spyOn(storage.bucket, 'put'); vi.spyOn(storage.bucket, 'delete');
});
afterEach(() => {
  expect(storage.bucket.put).not.toHaveBeenCalled(); expect(storage.bucket.delete).not.toHaveBeenCalled();
  store.close();
});

function snapshot() {
  return {
    changes: store.sql.prepare('SELECT total_changes() AS n').get()?.n,
    rows: tables.map(table => store.sql.prepare('SELECT * FROM ' + table + ' ORDER BY rowid').all()),
    audio: [...storage.objects.entries()].map(([key, object]) => [key, [...object.bytes]]),
  };
}
async function call(input: Request) {
  const before = snapshot();
  const response = await handleApiRequest(input);
  expect(snapshot()).toEqual(before);
  return response;
}
const post = (data: unknown, headers: Record<string, string> = {}) => call(request('admin/production', 'POST', data, headers));
const translate = { action: 'translate', text: 'The traveler returned.', sourceLanguage: 'Tiếng Anh', provider: 'groq' };
const synthesize = { action: 'synthesize', text: 'Người lữ khách trở về.', voice: 'speechify:thanh-diep' };
const translatedResponse = (text = 'Người lữ khách trở về.') => Response.json({ choices: [{ message: { content: text } }] });
const speechifyAudio = () => Response.json({ audio_data: Buffer.from(wave).toString('base64'), audio_format: 'wav' });

describe('A-PRODUCTION: independent generation never persists production content', () => {
  it('returns viewer, provider availability and only downloadable legacy summaries', async () => {
    Object.assign(runtime.env, { GROQ_API_KEY: 'qa-groq', GEMINI_API_KEY: 'qa-gemini' });
    const response = await call(request('admin/production'));
    expect(response.status).toBe(200);
    const data = await response.json() as { legacyProjects: unknown[]; voiceProviders: unknown };
    expect(data.voiceProviders).toEqual({ speechify: false });
    expect(data).toMatchObject({ viewerId: USER_A, translationProviders: { groq: true, gemini: true }, legacyProjects: [{ id: projectId, audioReady: true }] });
    expect(data).not.toHaveProperty('projects'); expect(data.legacyProjects[0]).not.toHaveProperty('sourceText');
    expect(JSON.stringify(data)).not.toContain('qa-groq'); expect(fetch).not.toHaveBeenCalled();
  });

  it('requires ADMIN for metadata, new actions and legacy audio', async () => {
    for (const [role, status] of [['anonymous', 401], ['listener', 403]] as const) {
      runtime.cookies.clear(); if (role === 'listener') signIn(store.sql, USER_B);
      for (const path of ['admin/production', 'admin/production/' + projectId + '/audio']) expect((await call(request(path))).status).toBe(status);
      for (const input of [translate, synthesize, { action: 'create' }, { action: 'preview_speechify' }]) expect((await post(input)).status).toBe(status);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejects missing/foreign Origin and cross-site POST before providers run', async () => {
    const deniedHeaders: Record<string, string>[] = [{ origin: '' }, { origin: 'https://evil.invalid' }, { 'sec-fetch-site': 'cross-site' }];
    for (const input of [translate, synthesize, { action: 'publish', projectId }]) {
      for (const headers of deniedHeaders) expect((await post(input, headers)).status).toBe(403);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(['create', 'translate_next', 'prepare_audio', 'voice_next', 'publish'])('retires %s with 410 even for an existing ready project', async action => {
    const response = await post({ action, projectId, novelId: NOVEL });
    expect(response.status).toBe(410); expect(await response.text()).toContain('độc lập'); expect(fetch).not.toHaveBeenCalled();
  });

  it.each(['groq', 'gemini'])('translates through selected %s without a novel or project', async provider => {
    store.sql.exec('DELETE FROM novels');
    Object.assign(runtime.env, { GROQ_API_KEY: 'qa-groq', GEMINI_API_KEY: 'qa-gemini' });
    vi.mocked(fetch).mockResolvedValueOnce(translatedResponse());
    const response = await post({ ...translate, provider });
    expect(response.status).toBe(200); expect(await response.json()).toEqual({ text: 'Người lữ khách trở về.' });
    expect(response.headers.get('cache-control')).toBe('private, no-store'); expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(String(url)).toContain(provider === 'groq' ? 'api.groq.com' : 'generativelanguage.googleapis.com');
    expect(JSON.parse(String(init?.body)).messages[1].content).toBe('Ngôn ngữ nguồn: Tiếng Anh\n\nThe traveler returned.');
  });

  it.each(productionSourceLanguages)('accepts allowed source language %s', async sourceLanguage => {
    runtime.env.GROQ_API_KEY = 'qa-groq'; vi.mocked(fetch).mockResolvedValueOnce(translatedResponse());
    expect((await post({ ...translate, sourceLanguage })).status).toBe(200);
  });

  it.each([
    { ...translate, text: '' }, { ...translate, text: '   ' }, { ...translate, text: 'x'.repeat(6001) },
    { ...translate, provider: 'other' }, { ...translate, sourceLanguage: 'Tiếng Việt' },
    { ...translate, sourceLanguage: 'unrestricted prompt' }, { ...translate, novelId: NOVEL },
    { ...synthesize, text: 'x'.repeat(1001) }, { ...synthesize, text: '' },
    { ...synthesize, voice: 'google:vi-VN-Wavenet-A' }, { ...synthesize, voice: 'azure:vi-VN-HoaiMyNeural' },
    { ...synthesize, voice: 'gemini:Charon' }, { ...synthesize, voice: 'old-voice' },
    { action: 'preview_gemini' }, { action: 'preview_speechify', voice: 'gemini:Charon' },
    { ...synthesize, voice: '' }, { ...synthesize, projectId }, { action: 'unknown' },
  ])('rejects invalid input before provider invocation %#', async input => {
    expect((await post(input)).status).toBe(400); expect(fetch).not.toHaveBeenCalled();
  });

  it('accepts exact translation and TTS chunk boundaries without silently splitting requests', async () => {
    Object.assign(runtime.env, { GROQ_API_KEY: 'qa-groq', SPEECHIFY_API_KEY: 'qa-speechify' });
    const translationParts = splitProductionText('中'.repeat(6001), 6000);
    const speechParts = splitProductionText('ế'.repeat(1001), 1000);
    expect(translationParts.map(part => part.length)).toEqual([6000, 1]); expect(speechParts.map(part => part.length)).toEqual([1000, 1]);
    for (const text of translationParts) { vi.mocked(fetch).mockResolvedValueOnce(translatedResponse()); expect((await post({ ...translate, text })).status).toBe(200); }
    for (const text of speechParts) { vi.mocked(fetch).mockResolvedValueOnce(speechifyAudio()); expect((await post({ ...synthesize, text })).status).toBe(200); }
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('returns raw mono 16-bit 24kHz PCM, not a persisted WAV or project', async () => {
    runtime.env.SPEECHIFY_API_KEY = 'qa-speechify'; vi.mocked(fetch).mockResolvedValueOnce(speechifyAudio());
    const response = await post(synthesize);
    expect(response.status).toBe(200); expect(response.headers.get('content-type')).toBe('application/octet-stream');
    expect(response.headers.get('cache-control')).toBe('private, no-store'); expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0]?.[1]?.body))).toMatchObject({ voice_id: 'thanh-diep', output_format: 'wav_24000' });
  });

  it.each(['thanh-diep', 'lam', 'ngon', 'an-nhien'])('synthesizes selected Speechify %s with no automatic fallback', async name => {
    runtime.env.SPEECHIFY_API_KEY = 'qa-speechify';
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ audio_data: Buffer.from(wave).toString('base64'), audio_format: 'wav', output_format: 'wav_24000' }));
    const response = await post({ ...synthesize, voice: 'speechify:' + name });
    expect(response.status).toBe(200); expect(new Uint8Array(await response.arrayBuffer())).toEqual(wave.subarray(44)); expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0]?.[1]?.body))).toMatchObject({ voice_id: name });
  });

  it('rejects missing selected provider configuration without using another configured service', async () => {
    runtime.env.GEMINI_API_KEY = 'qa-other-provider';
    expect((await post(translate)).status).toBe(409); expect((await post(synthesize)).status).toBe(409); expect(fetch).not.toHaveBeenCalled();
  });

  it.each([402, 429, 500])('returns synthesis provider failure %s without content/audit writes or retries', async status => {
    runtime.env.SPEECHIFY_API_KEY = 'qa-speechify'; vi.mocked(fetch).mockResolvedValueOnce(new Response('private upstream detail', { status }));
    const response = await post(synthesize);
    expect(response.status).toBe(status === 500 ? 502 : status); expect(await response.text()).not.toContain('private upstream'); expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('returns translation failures without saving partial content', async () => {
    runtime.env.GROQ_API_KEY = 'qa-groq';
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ error: { message: 'Provider unavailable' } }, { status: 500 }));
    expect((await post(translate)).status).toBe(502);
    vi.mocked(fetch).mockResolvedValueOnce(translatedResponse(' ')); expect((await post(translate)).status).toBe(502); expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('rejects malformed audio rather than returning an unusable PCM buffer', async () => {
    runtime.env.SPEECHIFY_API_KEY = 'qa-speechify'; vi.mocked(fetch).mockResolvedValueOnce(Response.json({ audio_data: Buffer.from('bad audio').toString('base64'), audio_format: 'wav' }));
    expect((await post(synthesize)).status).toBe(502); expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('keeps fixed preview compatibility and legacy read/download read-only', async () => {
    runtime.env.SPEECHIFY_API_KEY = 'qa-speechify';
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ audio_data: Buffer.from(wave).toString('base64'), audio_format: 'wav' }));
    const preview = await post({ action: 'preview_speechify' });
    expect(preview.headers.get('content-type')).toBe('audio/wav'); expect(new Uint8Array(await preview.arrayBuffer())).toEqual(wave);
    const detail = await call(request('admin/production?id=' + projectId)); expect(await detail.json()).toMatchObject({ viewerId: USER_A, project: { id: projectId, sourceText: 'Old source' } });
    const download = await call(request('admin/production/' + projectId + '/audio')); expect(new Uint8Array(await download.arrayBuffer())).toEqual(wave); expect(fetch).toHaveBeenCalledTimes(1);
  });
});
