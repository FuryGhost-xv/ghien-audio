import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requireAdmin } from '../../features/admin/server/admin';
import { createWaveFile } from '../../features/production/domain/text-chunks';
import { productionAction, listProduction, readProductionAudio } from '../../features/production/server/studio';
import { createBucket, createDatabase, NOVEL, seedNovel, seedUser, signIn, USER_A } from '../support/storage';
import { request } from '../support/runtime';

let store: ReturnType<typeof createDatabase>, storage: ReturnType<typeof createBucket>;
beforeEach(() => {
  store = createDatabase(); storage = createBucket(); seedNovel(store.sql);
  seedUser(store.sql, USER_A, 'ADMIN'); signIn(store.sql);
});
afterEach(() => store.close());

const azureVoice = 'azure:vi-VN-HoaiMyNeural';
const googleVoice = 'google:vi-VN-Wavenet-D';
const fetcher: typeof fetch = async input => {
  const url = String(input);
  if (url.endsWith('/chat/completions')) return new Response(JSON.stringify({ choices: [{ message: { content: 'Bản dịch tiếng Việt.' } }] }));
  if (url === 'https://southeastasia.tts.speech.microsoft.com/cognitiveservices/v1') return new Response(new Uint8Array(48000));
  if (url === 'https://texttospeech.googleapis.com/v1/text:synthesize') {
    return new Response(JSON.stringify({ audioContent: Buffer.from(createWaveFile([new Uint8Array(48000)])).toString('base64') }));
  }
  throw new Error('Unexpected provider endpoint: ' + url);
};
const config = {
  azureSpeechKey: 'qa-azure', azureSpeechRegion: 'southeastasia', googleTtsApiKey: 'qa-google', groqApiKey: 'qa', fetcher,
};

async function createProject(chapterNumber = 2) {
  const user = await requireAdmin(store.db);
  const created = await productionAction(store.db, storage.bucket, user, {
    action: 'create', novelId: NOVEL, chapterNumber, title: 'Chương trực tuyến', sourceLanguage: 'Tiếng Trung', sourceText: 'Nội dung nguồn cần dịch.',
  }, config);
  return { user, projectId: created.project.id, chapterId: created.project.chapterId };
}

describe('I-PRODUCTION: dịch, tạo giọng và phát hành online', () => {
  it.each([azureVoice, googleVoice])('dịch, ghép WAV rồi phát hành chương bằng %s', async voice => {
    const { user, projectId, chapterId } = await createProject();
    await productionAction(store.db, storage.bucket, user, { action: 'translate_next', projectId, provider: 'groq' }, config);
    const translated = await productionAction(store.db, storage.bucket, user, { action: 'translate_next', projectId, provider: 'groq' }, config);
    expect(translated.project).toMatchObject({ status: 'TRANSLATED', translatedText: 'Bản dịch tiếng Việt.' });
    const prepared = await productionAction(store.db, storage.bucket, user, {
      action: 'prepare_audio', projectId, translatedText: 'Bản dịch đã biên tập.', voice,
    }, config);
    expect(prepared.project).toMatchObject({ voice, totalParts: 1 });
    await productionAction(store.db, storage.bucket, user, { action: 'voice_next', projectId }, config);
    const ready = await productionAction(store.db, storage.bucket, user, { action: 'voice_next', projectId }, config);
    expect(ready.project).toMatchObject({ voice, status: 'AUDIO_READY', audioReady: true, durationSeconds: 1 });
    const preview = await readProductionAudio(store.db, storage.bucket, request('admin/production/audio', 'GET', undefined, { range: 'bytes=0-43' }), projectId);
    expect(preview.status).toBe(206); expect(preview.headers.get('content-type')).toBe('audio/wav');
    const header = await preview.arrayBuffer(), view = new DataView(header);
    expect(new TextDecoder().decode(header.slice(0, 4))).toBe('RIFF');
    expect(new TextDecoder().decode(header.slice(8, 12))).toBe('WAVE');
    expect(view.getUint32(24, true)).toBe(24000); expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint16(34, true)).toBe(16); expect(view.getUint32(40, true)).toBe(48000);
    expect([...storage.objects.keys()].filter(key => key.startsWith('production/'))).toEqual([]);
    const published = await productionAction(store.db, storage.bucket, user, { action: 'publish', projectId }, config);
    expect(published.project.status).toBe('PUBLISHED');
    expect(store.sql.prepare('SELECT audio_key FROM chapters WHERE id=?').get(chapterId)?.audio_key).toMatch(/\.wav$/);
    const listed = await listProduction(store.db), projects = 'projects' in listed ? listed.projects || [] : [];
    expect(projects).toHaveLength(1); expect('sourceText' in projects[0]!).toBe(false);
  });

  it('giữ bản dịch, giọng đã chọn và các đoạn DONE khi thử lại sau quota; không tự đổi dịch vụ', async () => {
    const { user, projectId } = await createProject();
    const translatedText = 'a'.repeat(2400);
    const prepared = await productionAction(store.db, storage.bucket, user, { action: 'prepare_audio', projectId, translatedText, voice: googleVoice }, config);
    expect(prepared.project.totalParts).toBe(3);
    const parts = store.sql.prepare('SELECT text FROM production_audio_parts WHERE project_id=? ORDER BY position').all(projectId);
    expect(parts.every(part => String(part.text).length <= 1000)).toBe(true);
    const transport = vi.fn<typeof fetch>()
      .mockImplementationOnce(fetcher)
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: 'Quota exhausted' } }), { status: 429 }))
      .mockImplementation(fetcher);
    const resumedConfig = { ...config, fetcher: transport };
    await productionAction(store.db, storage.bucket, user, { action: 'voice_next', projectId, voice: azureVoice }, resumedConfig);
    await expect(productionAction(store.db, storage.bucket, user, { action: 'voice_next', projectId }, resumedConfig)).rejects.toMatchObject({ status: 429 });
    expect(transport).toHaveBeenCalledTimes(2);
    expect((await listProduction(store.db, projectId)).project).toMatchObject({ status: 'FAILED', voice: googleVoice, voicedParts: 1, totalParts: 3, translatedText });
    for (let step = 0; step < 3; step++) await productionAction(store.db, storage.bucket, user, { action: 'voice_next', projectId }, resumedConfig);
    expect(transport).toHaveBeenCalledTimes(4);
    expect(transport.mock.calls.every(([url]) => url === 'https://texttospeech.googleapis.com/v1/text:synthesize')).toBe(true);
    expect(transport.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).voice.name)).toEqual(Array(4).fill('vi-VN-Wavenet-D'));
    expect((await listProduction(store.db, projectId)).project).toMatchObject({ status: 'AUDIO_READY', audioReady: true, voice: googleVoice, durationSeconds: 3 });
  });

  it.each(['cosyvoice', 'vieneu'])('không trộn audio %s cũ; chuẩn bị lại giữ bản dịch và xóa audio tạm', async oldVoice => {
    const { user, projectId } = await createProject();
    const oldKey = 'production/' + projectId + '/0000.pcm';
    store.sql.prepare("UPDATE production_projects SET translated_text=?,voice=?,voice_instructions='Đọc rõ.',status='VOICING' WHERE id=?").run('Bản dịch đã sửa.', oldVoice, projectId);
    store.sql.prepare("INSERT INTO production_audio_parts(project_id,position,text,audio_key,byte_count,status) VALUES(?,0,?,?,2,'DONE')").run(projectId, 'Đoạn cũ.', oldKey);
    store.sql.prepare("INSERT INTO production_audio_parts(project_id,position,text) VALUES(?,1,'Đoạn chưa tạo.')").run(projectId);
    await storage.bucket.put(oldKey, new Uint8Array([1, 2]));
    const noNetwork = vi.fn<typeof fetch>();
    await expect(productionAction(store.db, storage.bucket, user, { action: 'voice_next', projectId }, { ...config, fetcher: noNetwork })).rejects.toMatchObject({ status: 409 });
    expect(noNetwork).not.toHaveBeenCalled(); expect(storage.objects.has(oldKey)).toBe(true);
    const prepared = await productionAction(store.db, storage.bucket, user, { action: 'prepare_audio', projectId, translatedText: 'Bản dịch đã sửa.', voice: azureVoice }, config);
    expect(prepared.project).toMatchObject({ voice: azureVoice, voiceInstructions: '', translatedText: 'Bản dịch đã sửa.', voicedParts: 0, totalParts: 1, status: 'VOICING' });
    expect(storage.objects.has(oldKey)).toBe(false);
  });

  it('giữ audio cũ đã sẵn sàng để nghe thử và phát hành', async () => {
    const { user, projectId, chapterId } = await createProject();
    const key = NOVEL + '/' + chapterId + '/' + 'e'.repeat(64) + '.wav';
    await storage.bucket.put(key, createWaveFile([new Uint8Array(48000)]), {
      customMetadata: { uploadedBy: user.id, chapterId, novelId: NOVEL, generatedBy: 'qwen-cosyvoice' },
    });
    store.sql.prepare("UPDATE production_projects SET voice='cosyvoice',audio_key=?,duration_seconds=1,status='AUDIO_READY' WHERE id=?").run(key, projectId);
    expect((await readProductionAudio(store.db, storage.bucket, request('admin/production/audio'), projectId)).status).toBe(200);
    const noNetwork = vi.fn<typeof fetch>();
    const published = await productionAction(store.db, storage.bucket, user, { action: 'publish', projectId }, { fetcher: noNetwork });
    expect(published.project.status).toBe('PUBLISHED'); expect(noNetwork).not.toHaveBeenCalled();
  });

  it('thiếu cấu hình TTS không gọi mạng, giữ đoạn chờ rồi tiếp tục khi cấu hình đúng', async () => {
    const { user, projectId } = await createProject();
    await productionAction(store.db, storage.bucket, user, { action: 'prepare_audio', projectId, translatedText: 'Bản dịch.', voice: azureVoice }, config);
    const noNetwork = vi.fn<typeof fetch>();
    await expect(productionAction(store.db, storage.bucket, user, { action: 'voice_next', projectId }, { googleTtsApiKey: 'other-provider', fetcher: noNetwork })).rejects.toMatchObject({ status: 409 });
    expect(noNetwork).not.toHaveBeenCalled(); expect(storage.objects.size).toBe(0);
    expect((await listProduction(store.db, projectId)).project).toMatchObject({ status: 'FAILED', audioReady: false, voicedParts: 0, totalParts: 1 });
    await productionAction(store.db, storage.bucket, user, { action: 'voice_next', projectId }, config);
    const ready = await productionAction(store.db, storage.bucket, user, { action: 'voice_next', projectId }, config);
    expect(ready.project.status).toBe('AUDIO_READY');
  });

  it('thiếu khóa dịch lưu lỗi và giữ nội dung nguồn để tiếp tục sau', async () => {
    const { user, projectId } = await createProject();
    await expect(productionAction(store.db, storage.bucket, user, { action: 'translate_next', projectId, provider: 'gemini' }, {})).rejects.toThrow('Chưa cấu hình');
    expect((await listProduction(store.db, projectId)).project).toMatchObject({ status: 'FAILED', translatedChunks: 0, sourceText: 'Nội dung nguồn cần dịch.' });
  });
});
