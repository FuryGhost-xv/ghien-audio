import { test, expect } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes, scryptSync } from 'node:crypto';
import { createRequire } from 'node:module';
import { Database } from '@ghien-audio/database';
import { migrate } from '@ghien-audio/database/migrate';

const require = createRequire(import.meta.url);
const enabled = Boolean(process.env.TEST_DATABASE_URL);
// These deterministic local providers verify plumbing, never translation or voice quality.
const vietnamese =
  'Người lữ khách dừng lại bên sông. Trên mặt nước yên bình, ánh trăng soi đường về nhà.';
function wav() {
  const rate = 24000,
    seconds = 12,
    n = rate * seconds,
    buffer = Buffer.alloc(44 + n * 2);
  buffer.write('RIFF');
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++)
    buffer.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 220 * i) / rate) * 500), 44 + i * 2);
  return buffer;
}
async function startFixture(): Promise<{ server: Server; url: string }> {
  const server = createServer(async (req, res) => {
    if (req.url === '/v1/audio/speech') {
      res.setHeader('Content-Type', 'audio/wav');
      res.end(wav());
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const body = Buffer.concat(chunks).toString();
    const content = body.includes('Extract important named entities')
      ? ' {"entities":[]}'
      : vietnamese;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        choices: [{ message: { content }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 20, completion_tokens: 20 },
      }),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No fixture port');
  return { server, url: `http://127.0.0.1:${address.port}` };
}
test.describe('production integration with local test providers', () => {
  test.skip(!enabled, 'Set TEST_DATABASE_URL to an isolated UTF8 PostgreSQL test database.');
  test.setTimeout(120000);
  let database: Database, fixture: Awaited<ReturnType<typeof startFixture>>, worker: ChildProcess;
  let email: string,
    password: string,
    voiceId: string,
    workerLog = '';
  test.beforeAll(async () => {
    database = new Database(process.env.TEST_DATABASE_URL!);
    await migrate(database.pool);
    email = `e2e-${randomBytes(6).toString('hex')}@example.test`;
    password = randomBytes(18).toString('base64url');
    const salt = randomBytes(16).toString('hex');
    await database.createUser({
      email,
      passwordHash: `${salt}:${scryptSync(password, salt, 64).toString('hex')}`,
    });
    voiceId = (
      await database.createVoice({
        name: 'Giọng fixture kiểm thử',
        provider: 'local',
        providerVoiceId: 'test-tone',
        language: 'vi',
      })
    ).id;
    fixture = await startFixture();
    worker = spawn(process.execPath, ['--import', 'tsx', 'apps/worker/src/index.ts'], {
      cwd: process.cwd(),
      windowsHide: true,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        DATABASE_URL: process.env.TEST_DATABASE_URL,
        LOCAL_LLM_URL: fixture.url,
        LOCAL_TTS_URL: fixture.url,
        LOCAL_LLM_MODEL: 'test-local',
        WORKER_POLL_MS: '100',
        FFMPEG_PATH: require('@ffmpeg-installer/ffmpeg').path,
        FFPROBE_PATH: require('@ffprobe-installer/ffprobe').path,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    worker.stdout?.on('data', (data) => {
      workerLog += String(data);
    });
    worker.stderr?.on('data', (data) => {
      workerLog += String(data);
    });
  });
  test.afterAll(async () => {
    worker?.kill();
    if (fixture) await new Promise<void>((resolve) => fixture.server.close(() => resolve()));
    await database?.close();
  });
  test('imports, translates, approves, produces preview/audio, publishes and resumes', async ({
    page,
    request,
  }) => {
    const headers = { Origin: 'http://127.0.0.1:3000' };
    const post = async (path: string, body: unknown) => {
      const r = await request.post(path, { data: body, headers });
      expect(r.ok(), `${path}: ${await r.text()}\n${workerLog}`).toBeTruthy();
      return r.json();
    };
    expect((await request.get('/api/admin/novels')).status()).toBe(401);
    expect(
      (
        await request.post('/api/auth/login', {
          data: { email, password },
          headers: { Origin: 'https://example.invalid' },
        })
      ).status(),
    ).toBe(403);
    await post('/api/auth/login', { email, password });
    const { novel } = await post('/api/admin/novels', {
      title: 'Câu chuyện kiểm thử kỹ thuật',
      author: 'Fixture nội bộ',
      sourceLanguage: 'en',
      rightsStatus: 'OWNED',
      genres: ['Kiểm thử'],
      description: 'Dữ liệu kiểm thử; âm thanh là tín hiệu kỹ thuật, không phải giọng TTS.',
    });
    const { chapter } = await post('/api/admin/chapters', {
      novelId: novel.id,
      number: 1,
      title: 'Bên sông',
      rawText: 'The traveler stopped by the river. The moon lit the way home.',
    });
    const action = (value: string, extra: Record<string, unknown> = {}) =>
      post(`/api/admin/studio/${chapter.id}`, { action: value, ...extra });
    const studio = async () => {
      const response = await request.get(`/api/admin/studio/${chapter.id}`);
      return response.json();
    };
    await action('translate');
    await expect
      .poll(async () => (await studio()).chapter.status, { timeout: 30000 })
      .toBe('TRANSLATED');
    expect((await studio()).translationText).toContain('Người lữ khách');
    await action('save_text', { text: vietnamese });
    await action('approve_text');
    const preview = await action('preview', { text: vietnamese.slice(0, 50), voiceId, speed: 1 });
    await expect
      .poll(async () => (await database.getJob(preview.id)).status, { timeout: 30000 })
      .toBe('COMPLETED');
    await action('generate_audio', { voiceId, speed: 1 });
    await expect
      .poll(async () => (await studio()).chapter.status, { timeout: 30000 })
      .toBe('AUDIO_READY');
    const ready = await studio();
    expect(ready.segments.length).toBeGreaterThan(0);
    const anonymous = await page.context().request.get(ready.audio.url);
    expect(anonymous.status()).toBe(401);
    await action('approve_audio');
    await action('publish');
    const publicResult = await request.get(`/api/novels/${novel.id}`);
    const data = await publicResult.json();
    expect(JSON.stringify(data)).not.toContain('traveler');
    expect(JSON.stringify(data)).not.toContain('Người lữ khách');
    const range = await request.get(data.chapters[0].audioUrl, {
      headers: { Range: 'bytes=0-100' },
    });
    expect(range.status()).toBe(206);
    expect((await range.body()).length).toBe(101);
    await page.goto(`/novels/${novel.id}`);
    await page.getByRole('button', { name: 'Nghe ngay', exact: true }).click();
    const audio = page.locator('audio').last();
    await expect
      .poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime))
      .toBeGreaterThan(0.1);
    await audio.evaluate((el: HTMLAudioElement) => {
      el.currentTime = 4;
    });
    await post('/api/progress', {
      novelId: novel.id,
      chapterId: chapter.id,
      positionSeconds: 4,
      durationSeconds: 12,
    });
    expect((await (await request.get('/api/progress')).json()).items[0].positionSeconds).toBe(4);
    await page.getByRole('link', { name: 'Tìm kiếm', exact: true }).first().click();
    await expect
      .poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime))
      .toBeGreaterThan(4);
    await page.getByRole('button', { name: 'Tạm dừng', exact: true }).first().click();
    await page.reload();
    await expect
      .poll(() =>
        page
          .locator('audio')
          .last()
          .evaluate((el: HTMLAudioElement) => el.currentTime),
      )
      .toBeGreaterThan(3);
  });
});
