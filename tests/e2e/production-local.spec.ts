import { test, expect, type BrowserContext, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createWaveFile } from '../../features/production/domain/text-chunks';
import type { LocalAudioDraft } from '../../features/production/client/local-draft';
import type { ProductionWorkspaceResponse } from '../../features/production/types';

let cookies: Awaited<ReturnType<BrowserContext['cookies']>>;
const viewerId = '30000000-0000-4000-8000-000000000001';
const config: ProductionWorkspaceResponse = {
  viewerId, voiceProviders: { speechify: true },
  translationProviders: { groq: true, gemini: false }, legacyProjects: [],
};
type Command = { action: string; text: string; voice?: string; provider?: string; sourceLanguage?: string };
const pcmSize = 24_000;
function pcm(value: number) {
  const bytes = new Uint8Array(pcmSize), view = new DataView(bytes.buffer);
  for (let sample = 0; sample < pcmSize / 2; sample++) {
    view.setInt16(sample * 2, Math.round(Math.sin(2 * Math.PI * value * 220 * sample / 24_000) * 16_000), true);
  }
  return bytes;
}

test.beforeAll(async ({ browser, baseURL }) => {
  if (baseURL !== 'http://127.0.0.1:3011') throw new Error('Disposable local QA only.');
  const context = await browser.newContext({ baseURL });
  try {
    const response = await context.request.post('/api/auth/login', {
      headers: { Origin: baseURL }, data: { email: 'qa-admin@example.invalid', password: 'QA-Local-Only-2026!' },
    });
    expect(response.status()).toBe(200);
    cookies = await context.cookies();
  } finally { await context.close(); }
});
test.beforeEach(async ({ context, page, baseURL }) => {
  await context.addCookies(cookies);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.protocol.startsWith('http') && url.origin !== baseURL ? route.abort() : route.continue();
  });
});

async function mockProduction(page: Page, onCommand: (input: Command, route: Route, count: number) => Promise<void>, getConfig = () => config) {
  const commands: Command[] = [];
  await page.route('**/api/admin/production', async route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: getConfig() });
    expect(route.request().method()).toBe('POST');
    const input = route.request().postDataJSON() as Command;
    expect(['translate', 'synthesize']).toContain(input.action);
    commands.push(input);
    await onCommand(input, route, commands.length);
  });
  return commands;
}
async function openStudio(page: Page) {
  await page.goto('/admin');
  await page.getByRole('tab', { name: 'Dịch & lồng giọng', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Tạo audio độc lập', exact: true })).toBeVisible();
  await expect(page.getByLabel('Tên file', { exact: true })).toBeVisible();
}
async function readDraft(page: Page, owner = viewerId) {
  return page.evaluate(async id => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('ghien-audio-local-studio', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const draft = await new Promise<LocalAudioDraft | undefined>((resolve, reject) => {
      const request = database.transaction('drafts').objectStore('drafts').get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    database.close();
    return draft && { ...draft, speech: draft.speech && { ...draft.speech, parts: draft.speech.parts.map(part => part.size) } };
  }, owner);
}
async function downloadAudio(page: Page, label = 'Tải audio (.mp3)') {
  const downloaded = page.waitForEvent('download');
  await page.getByRole('link', { name: label, exact: true }).click();
  const download = await downloaded, path = await download.path();
  expect(path).not.toBeNull();
  return { bytes: readFileSync(path!), name: download.suggestedFilename() };
}
async function expectMp3(page: Page, bytes: Buffer, tones: number[]) {
  expect(bytes.subarray(0, 4).toString('ascii')).not.toBe('RIFF');
  const offset = bytes.subarray(0, 3).toString('ascii') === 'ID3'
    ? 10 + ((bytes[6] & 127) << 21) + ((bytes[7] & 127) << 14) + ((bytes[8] & 127) << 7) + (bytes[9] & 127) : 0;
  expect(bytes.length).toBeGreaterThan(offset + 4);
  expect(bytes[offset]).toBe(255);
  expect(bytes[offset + 1] & 224).toBe(224);
  expect((bytes[offset + 1] >> 3) & 3).toBe(2); // MPEG-2
  expect((bytes[offset + 1] >> 1) & 3).toBe(1); // Layer III
  expect((bytes[offset + 2] >> 2) & 3).toBe(1); // 24 kHz
  expect(bytes[offset + 2] >> 4).toBe(10); // 96 kbps
  expect(bytes[offset + 3] >> 6).toBe(3); // mono
  const decoded = await page.evaluate(async ({ data, count }) => {
    const context = new OfflineAudioContext(1, 24_000, 24_000);
    const audio = await context.decodeAudioData(Uint8Array.from(data).buffer);
    const samples = audio.getChannelData(0);
    const signals = Array.from({ length: count }, (_, index) => {
      // Inspect the middle of each half-second tone, away from encoder delay and chunk boundaries.
      const start = Math.round((index * 0.5 + 0.15) * audio.sampleRate);
      const end = Math.round((index * 0.5 + 0.35) * audio.sampleRate);
      let crossings = 0, energy = 0;
      for (let sample = start; sample < end; sample++) {
        energy += samples[sample] ** 2;
        if (samples[sample - 1] <= 0 && samples[sample] > 0) crossings++;
      }
      return { frequency: crossings * audio.sampleRate / (end - start), rms: Math.sqrt(energy / (end - start)) };
    });
    return { duration: audio.duration, channels: audio.numberOfChannels, signals };
  }, { data: Array.from(bytes), count: tones.length });
  expect(decoded.channels).toBe(1);
  expect(decoded.duration).toBeGreaterThanOrEqual(tones.length * 0.5 - 0.02);
  expect(decoded.duration).toBeLessThan(tones.length * 0.5 + 0.15);
  decoded.signals.forEach((signal, index) => {
    expect(signal.rms).toBeGreaterThan(0.1);
    expect(Math.abs(signal.frequency - tones[index] * 220)).toBeLessThan(20);
  });
}

test('E-LOCAL-AUDIO: quota, reload/resume, automatic MP3 and changing voice preserve only matching parts', async ({ page }) => {
  const parts = ['A'.repeat(800), 'B'.repeat(800)], text = parts.join('\n\n');
  let pending: Route | undefined;
  const commands = await mockProduction(page, async (input, route, count) => {
    expect(input.action).toBe('synthesize');
    if (count === 2) return route.fulfill({ status: 429, json: { error: { message: 'Hết hạn mức. Hãy tiếp tục sau.' } } });
    if (count === 4) { pending = route; return; }
    await route.fulfill({ contentType: 'audio/pcm', body: Buffer.from(pcm(count === 1 ? 1 : count === 3 ? 2 : 4)) });
  }, () => ({ ...config, translationProviders: { groq: false, gemini: false } }));
  await openStudio(page);
  await expect(page.getByRole('radio', { name: 'Có sẵn tiếng Việt', exact: true })).toBeChecked();
  await expect(page.getByRole('combobox', { name: /Truyện|Chương/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Phát hành chương', exact: true })).toHaveCount(0);
  await page.getByLabel('Tên file', { exact: true }).fill('Bình minh');
  await page.getByRole('textbox', { name: 'Nội dung tiếng Việt', exact: true }).fill(text);
  await page.getByRole('button', { name: 'Tạo audio', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Hết hạn mức. Hãy tiếp tục sau.');
  await expect(page.getByText('Audio chưa hoàn tất · 1/2 đoạn', { exact: false })).toBeVisible();
  expect((await readDraft(page))?.speech?.parts).toEqual([pcmSize]);
  const partial = await downloadAudio(page, 'Tải phần đã tạo (.mp3)');
  expect(partial.name).toBe('Bình minh-chua-hoan-tat.mp3');
  await expectMp3(page, partial.bytes, [1]);
  await page.reload();
  await page.getByRole('tab', { name: 'Dịch & lồng giọng', exact: true }).click();
  await expect(page.getByLabel('Tên file', { exact: true })).toHaveValue('Bình minh');
  await expect(page.getByRole('textbox', { name: 'Nội dung tiếng Việt', exact: true })).toHaveValue(text);
  await page.getByRole('button', { name: 'Tiếp tục tạo audio', exact: true }).click();
  await expect(page.getByText('Audio hoàn tất', { exact: false })).toBeVisible();
  expect(commands.map(command => command.text)).toEqual([parts[0], parts[1], parts[1]]);
  const downloaded = await downloadAudio(page);
  expect(downloaded.name).toBe('Bình minh.mp3');
  await expectMp3(page, downloaded.bytes, [1, 2]);
  const player = page.getByLabel('Audio trên máy của bạn', { exact: true });
  await expect(player).toHaveAttribute('src', /^blob:/);
  await page.getByRole('combobox', { name: 'Giọng tiếng Việt', exact: true }).selectOption('speechify:lam');
  await expect(player).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Tải audio (.mp3)', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Chuyển.*MP3|Đổi.*MP3/i })).toHaveCount(0);
  await page.getByRole('button', { name: 'Tạo audio', exact: true }).click();
  await expect.poll(() => commands.length).toBe(4);
  expect((await readDraft(page))?.speech).toMatchObject({ voice: 'speechify:lam', parts: [] });
  await expect(player).toHaveCount(0);
  await pending!.fulfill({ contentType: 'audio/pcm', body: Buffer.from(pcm(3)) });
  await expect(page.getByText('Audio hoàn tất · Khánh · Nam', { exact: true })).toBeVisible();
  expect(commands.slice(3)).toEqual(parts.map(part => ({ action: 'synthesize', text: part, voice: 'speechify:lam' })));
  await expectMp3(page, (await downloadAudio(page)).bytes, [3, 4]);
  expect(commands).toHaveLength(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('E-LOCAL-TRANSLATE: split long source, resume persisted translation and invalidate resume after manual editing', async ({ page }) => {
  const parts = ['甲'.repeat(3500), '乙'.repeat(3500)];
  const commands = await mockProduction(page, async (input, route, count) => {
    expect(input).toMatchObject({ action: 'translate', provider: 'groq', sourceLanguage: 'Tiếng Trung' });
    expect(input.text.length).toBeLessThanOrEqual(6000);
    if (count === 2 || count === 5) return route.fulfill({ status: 429, json: { error: { message: 'Tạm hết hạn mức dịch.' } } });
    await route.fulfill({ json: { text: input.text === parts[0] ? 'Bản dịch phần một.' : 'Bản dịch phần hai.' } });
  });
  await openStudio(page);
  await page.getByRole('radio', { name: 'Cần dịch sang tiếng Việt', exact: true }).check();
  await page.getByRole('textbox', { name: 'Văn bản nguồn', exact: true }).fill(parts.join('\n\n'));
  await page.getByRole('button', { name: 'Dịch sang tiếng Việt', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Tạm hết hạn mức dịch.');
  await expect(page.getByRole('textbox', { name: 'Nội dung tiếng Việt', exact: true })).toHaveValue('Bản dịch phần một.');
  await expect(page.getByRole('button', { name: 'Tạo audio', exact: true })).toBeDisabled();
  expect((await readDraft(page))?.translation?.parts).toEqual(['Bản dịch phần một.']);
  await page.reload();
  await page.getByRole('tab', { name: 'Dịch & lồng giọng', exact: true }).click();
  await page.getByRole('button', { name: 'Tiếp tục dịch', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Nội dung tiếng Việt', exact: true })).toHaveValue('Bản dịch phần một.\n\nBản dịch phần hai.');
  expect(commands.map(command => command.text)).toEqual([parts[0], parts[1], parts[1]]);
  await expect(page.getByRole('button', { name: 'Tạo audio', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Dịch sang tiếng Việt', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Tạm hết hạn mức dịch.');
  await page.getByRole('textbox', { name: 'Nội dung tiếng Việt', exact: true }).fill('Bản dịch tôi đã chỉnh tay.');
  await expect(page.getByRole('button', { name: 'Tiếp tục dịch', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tạo audio', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Dịch sang tiếng Việt', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Nội dung tiếng Việt', exact: true })).toHaveValue('Bản dịch phần một.\n\nBản dịch phần hai.');
  expect(commands.map(command => command.text)).toEqual([parts[0], parts[1], parts[1], parts[0], parts[1], parts[0], parts[1]]);
});

test('E-LOCAL-STOP: stop and leaving the studio abort pending requests without advancing saved parts', async ({ page }) => {
  const parts = ['A'.repeat(800), 'B'.repeat(800), 'C'.repeat(800)];
  let pending: Route | undefined;
  const commands = await mockProduction(page, async (input, route, count) => {
    expect(input.action).toBe('synthesize');
    if (count === 1) return route.fulfill({ contentType: 'audio/pcm', body: Buffer.from(pcm(1)) });
    pending = route;
  });
  await openStudio(page);
  await page.getByRole('textbox', { name: 'Nội dung tiếng Việt', exact: true }).fill(parts.join('\n\n'));
  await page.getByRole('button', { name: 'Tạo audio', exact: true }).click();
  await expect.poll(() => commands.length).toBe(2);
  await page.getByRole('button', { name: 'Dừng xử lý', exact: true }).click();
  await expect(page.getByText('Đã dừng. Các đoạn hoàn tất được giữ lại để tiếp tục.', { exact: true })).toBeVisible();
  await pending!.fulfill({ contentType: 'audio/pcm', body: Buffer.from(pcm(2)) }).catch(() => {});
  expect((await readDraft(page))?.speech?.parts).toEqual([pcmSize]);
  expect(commands).toHaveLength(2);
  await page.getByRole('button', { name: 'Tiếp tục tạo audio', exact: true }).click();
  await expect.poll(() => commands.length).toBe(3);
  await page.getByRole('tab', { name: 'Quản lý truyện', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Tạo audio độc lập', exact: true })).toHaveCount(0);
  await pending!.fulfill({ contentType: 'audio/pcm', body: Buffer.from(pcm(2)) }).catch(() => {});
  await page.getByRole('tab', { name: 'Dịch & lồng giọng', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Tiếp tục tạo audio', exact: true })).toBeEnabled();
  expect((await readDraft(page))?.speech?.parts).toEqual([pcmSize]);
  expect(commands.map(command => command.text)).toEqual([parts[0], parts[1], parts[1]]);
});

test('E-LOCAL-CONFIG: missing keys disable processing while legacy audio remains a native download', async ({ page }) => {
  const legacy = { id: '20000000-0000-4000-8000-000000000008', novelId: '10000000-0000-4000-8000-000000000001',
    novelTitle: 'Truyện cũ', chapterId: '40000000-0000-4000-8000-000000000008', chapterNumber: 1, title: 'Audio cũ',
    sourceLanguage: 'Tiếng Việt', voice: 'cosyvoice', status: 'AUDIO_READY' as const, audioReady: true, durationSeconds: 1,
    translatedChunks: 0, totalChunks: 0, voicedParts: 1, totalParts: 1, lastError: '', createdAt: '', updatedAt: '' };
  const commands = await mockProduction(page, async (_input, route) => { await route.abort(); }, () => ({
    ...config, voiceProviders: { speechify: false },
    translationProviders: { groq: false, gemini: false }, legacyProjects: [legacy],
  }));
  const wave = Buffer.from(createWaveFile([pcm(7)]));
  let legacyReads = 0;
  await page.route(`**/api/admin/production/${legacy.id}/audio`, async route => {
    expect(route.request().method()).toBe('GET'); legacyReads++;
    await route.fulfill({ contentType: 'audio/wav', body: wave });
  });
  await openStudio(page);
  await page.getByRole('textbox', { name: 'Nội dung tiếng Việt', exact: true }).fill('Văn bản đã có tiếng Việt.');
  await expect(page.getByRole('combobox', { name: 'Dịch vụ tạo giọng', exact: true })).toHaveCount(0);
  await expect(page.getByText('SpeechifyAI chưa có cấu hình.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạo audio', exact: true })).toBeDisabled();
  await page.getByRole('radio', { name: 'Cần dịch sang tiếng Việt', exact: true }).check();
  await page.getByRole('textbox', { name: 'Văn bản nguồn', exact: true }).fill('Hello.');
  await expect(page.getByRole('button', { name: 'Dịch sang tiếng Việt', exact: true })).toBeDisabled();
  await page.getByText('Audio đã tạo bằng luồng cũ', { exact: true }).click();
  await expect(page.getByRole('link', { name: 'Tải audio cũ', exact: true })).toHaveAttribute('href', `/api/admin/production/${legacy.id}/audio`);
  await expect(page.getByRole('link', { name: 'Tải audio cũ', exact: true })).toHaveAttribute('download', 'Audio cũ.wav');
  // Native downloads bypass Playwright route mocks; check the old link and its HTTP body separately.
  const bytes = await page.evaluate(async url => Array.from(new Uint8Array(await (await fetch(url)).arrayBuffer())),
    `/api/admin/production/${legacy.id}/audio`);
  expect(Buffer.from(bytes)).toEqual(wave);
  expect(legacyReads).toBe(1);
  expect(commands).toEqual([]);
});

test('E-LOCAL-STORAGE: failed initial IndexedDB write prevents any provider request', async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'drafts') throw new DOMException('QA quota exhausted', 'QuotaExceededError');
      return put.apply(this, args);
    };
  });
  const commands = await mockProduction(page, async (_input, route) => { await route.abort(); });
  await openStudio(page);
  await page.getByRole('textbox', { name: 'Nội dung tiếng Việt', exact: true }).fill('Nội dung không được gửi nếu lưu thất bại.');
  await page.getByRole('button', { name: 'Tạo audio', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('QA quota exhausted');
  await expect(page.getByRole('button', { name: 'Tạo audio', exact: true })).toBeEnabled();
  expect(commands).toEqual([]);
  expect(await readDraft(page)).toBeUndefined();
});

test('E-LOCAL-SAVE-STOP: stopping does not hide a failed checkpoint or discard the received audio', async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    let writes = 0;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'drafts' && ++writes === 2) {
        const transaction = this.transaction, onabort = transaction.onabort;
        transaction.onabort = event => {
          (window as unknown as { finishFailedSave: () => void }).finishFailedSave = () => onabort?.call(transaction, event);
        };
        transaction.abort();
        return {} as IDBRequest<IDBValidKey>;
      }
      return put.apply(this, args);
    };
  });
  const commands = await mockProduction(page, async (_input, route) => {
    await route.fulfill({ contentType: 'audio/pcm', body: Buffer.from(pcm(5)) });
  });
  await openStudio(page);
  await page.getByRole('textbox', { name: 'Nội dung tiếng Việt', exact: true }).fill('A'.repeat(800) + '\n\n' + 'B'.repeat(800));
  await page.getByRole('button', { name: 'Tạo audio', exact: true }).click();
  await expect.poll(() => page.evaluate(() => typeof (window as unknown as { finishFailedSave?: () => void }).finishFailedSave)).toBe('function');
  await page.getByRole('button', { name: 'Dừng xử lý', exact: true }).click();
  await page.evaluate(() => (window as unknown as { finishFailedSave: () => void }).finishFailedSave());
  await expect(page.getByRole('alert')).toContainText('Không lưu được trên trình duyệt.');
  await expect(page.getByText('Đã dừng.', { exact: false })).toHaveCount(0);
  expect((await readDraft(page))?.speech?.parts).toEqual([]);
  await expectMp3(page, (await downloadAudio(page, 'Tải phần đã tạo (.mp3)')).bytes, [5]);
  expect(commands).toHaveLength(1);
});

test('E-LOCAL-OWNER: working drafts and audio are isolated by the server viewerId', async ({ page }) => {
  let owner = viewerId;
  const other = '30000000-0000-4000-8000-000000000002';
  const commands = await mockProduction(page, async (input, route) => {
    expect(input.action).toBe('synthesize');
    await route.fulfill({ contentType: 'audio/pcm', body: Buffer.from(pcm(owner === viewerId ? 1 : 2)) });
  }, () => ({ ...config, viewerId: owner }));
  await openStudio(page);
  await page.getByRole('textbox', { name: 'Nội dung tiếng Việt', exact: true }).fill('Nội dung tài khoản A.');
  await page.getByRole('button', { name: 'Tạo audio', exact: true }).click();
  await expect(page.getByText('Audio hoàn tất', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạo lại audio', exact: true })).toBeEnabled();
  owner = other;
  await page.reload();
  await page.getByRole('tab', { name: 'Dịch & lồng giọng', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Nội dung tiếng Việt', exact: true })).toHaveValue('');
  await expect(page.getByLabel('Audio trên máy của bạn', { exact: true })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Nội dung tiếng Việt', exact: true }).fill('Nội dung tài khoản B.');
  await page.getByRole('button', { name: 'Tạo audio', exact: true }).click();
  await expect(page.getByText('Audio hoàn tất', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạo lại audio', exact: true })).toBeEnabled();
  owner = viewerId;
  await page.reload();
  await page.getByRole('tab', { name: 'Dịch & lồng giọng', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Nội dung tiếng Việt', exact: true })).toHaveValue('Nội dung tài khoản A.');
  await expectMp3(page, (await downloadAudio(page)).bytes, [1]);
  expect((await readDraft(page, other))?.text).toBe('Nội dung tài khoản B.');
  expect(commands.map(command => command.text)).toEqual(['Nội dung tài khoản A.', 'Nội dung tài khoản B.']);
});

test('E-LOCAL-MP3-UPLOAD: generated MP3 can be uploaded and published through chapter management', async ({ page }, info) => {
  const commands = await mockProduction(page, async (input, route) => {
    expect(input.action).toBe('synthesize');
    await route.fulfill({ contentType: 'audio/pcm', body: Buffer.from(pcm(3)) });
  });
  await openStudio(page);
  await page.getByLabel('Tên file', { exact: true }).fill('Audio đăng chương');
  await page.getByRole('textbox', { name: 'Nội dung tiếng Việt', exact: true }).fill('Audio được tạo trên trình duyệt để đăng chương.');
  await page.getByRole('button', { name: 'Tạo audio', exact: true }).click();
  const downloaded = await downloadAudio(page);
  expect(downloaded.name).toBe('Audio đăng chương.mp3');
  await expectMp3(page, downloaded.bytes, [3]);
  await expect(page.getByRole('button', { name: 'Tạo lại audio', exact: true })).toBeEnabled();
  const novelTitle = `Truyện MP3 tạo tự động ${info.project.name}`;
  // Browser fetch keeps the same localhost Secure-cookie behavior as the admin UI.
  const created = await page.evaluate(async title => {
    const response = await fetch('/api/admin/novels', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, author: 'Tác giả QA', sourceLanguage: 'Tiếng Việt' }) });
    return { status: response.status, data: await response.json() as { novel: { id: string } } };
  }, novelTitle);
  expect(created.status).toBe(200);
  const { novel } = created.data;
  // A dedicated hidden QA story avoids changing chapter numbers in other browser tests.
  await page.reload();
  await page.getByRole('tab', { name: 'Quản lý truyện', exact: true }).click();
  await page.getByRole('row').filter({ hasText: novelTitle }).getByRole('button', { name: 'Chỉnh sửa', exact: true }).click();
  const editor = page.locator('.cloud-admin-editor[role=dialog]');
  await editor.getByRole('tab', { name: 'Chương audio', exact: true }).click();
  await editor.getByRole('button', { name: 'Thêm chương', exact: true }).click();
  const title = `MP3 tạo tự động ${info.project.name}`;
  await editor.getByLabel('Tên chương', { exact: true }).fill(title);
  const voices = editor.getByRole('region', { name: 'Giọng đọc', exact: true });
  await voices.getByRole('button', { name: 'Thêm giọng đọc', exact: true }).click();
  await voices.getByLabel('Tên giọng đọc', { exact: true }).fill('Giọng kiểm thử');
  await voices.locator('input[type=file]').setInputFiles({
    name: downloaded.name, mimeType: 'audio/mpeg', buffer: downloaded.bytes,
  });
  await editor.getByRole('combobox', { name: 'Hiển thị chương', exact: true }).selectOption('PUBLISHED');
  await editor.getByRole('button', { name: 'Lưu và xuất bản', exact: true }).click();
  await expect(editor.locator('.admin-chapter-row').filter({ hasText: title })).toContainText('Đã xuất bản');
  const data = await page.evaluate(async id => (await fetch(`/api/admin/novels/${id}/chapters`)).json(), novel.id) as {
    chapters: { title: string; status: string; audioKey: string; audioUrl: string; durationSeconds: number }[];
  };
  const saved = data.chapters.find(chapter => chapter.title === title)!;
  expect(saved).toMatchObject({ status: 'PUBLISHED' });
  expect(saved.audioKey).toMatch(/\.mp3$/);
  expect(saved.durationSeconds).toBeGreaterThan(0.45);
  const savedAudio = await page.evaluate(async url => {
    const response = await fetch(url);
    return { status: response.status, type: response.headers.get('content-type'), bytes: Array.from(new Uint8Array(await response.arrayBuffer())) };
  }, saved.audioUrl);
  expect([200, 206]).toContain(savedAudio.status); // R2 supports range responses; compare the entire body below.
  expect(savedAudio.type).toBe('audio/mpeg');
  expect(Buffer.from(savedAudio.bytes)).toEqual(downloaded.bytes);
  expect(commands).toHaveLength(1);
});

test('E-LOCAL-MP3-RECOVERY: failed worker hides downloads and reload encodes saved PCM without another provider call', async ({ page }) => {
  let blocked = 0;
  await page.route('**/mp3.worker-*.js', route => { blocked++; return route.abort(); });
  const commands = await mockProduction(page, async (_input, route) => {
    await route.fulfill({ contentType: 'audio/pcm', body: Buffer.from(pcm(2)) });
  });
  await openStudio(page);
  await page.getByRole('textbox', { name: 'Nội dung tiếng Việt', exact: true }).fill('Nội dung đã được lưu để thử mã hóa lại.');
  await page.getByRole('button', { name: 'Tạo audio', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('MP3');
  expect(blocked).toBeGreaterThan(0);
  await expect(page.getByRole('link', { name: 'Tải audio (.mp3)', exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Audio trên máy của bạn', { exact: true })).toHaveCount(0);
  expect((await readDraft(page))?.speech?.parts).toEqual([pcmSize]);
  await page.unroute('**/mp3.worker-*.js');
  await page.reload();
  await page.getByRole('tab', { name: 'Dịch & lồng giọng', exact: true }).click();
  await expectMp3(page, (await downloadAudio(page)).bytes, [2]);
  expect(commands).toHaveLength(1);
});

test('E-LOCAL-OLD-VOICE: a saved draft keeps its MP3 and starts new synthesis with SpeechifyAI', async ({ page }) => {
  const commands = await mockProduction(page, async (_input, route) => {
    await route.fulfill({ contentType: 'audio/pcm', body: Buffer.from(pcm(2)) });
  });
  await openStudio(page);
  await page.evaluate(async ({ owner, bytes }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('ghien-audio-local-studio', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('drafts', 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.objectStore('drafts').put({
        title: 'Bản cũ', sourceLanguage: 'Tiếng Việt', sourceText: '', text: 'Lời kể cũ.',
        provider: 'groq', voice: 'gemini:Charon',
        speech: { voice: 'gemini:Charon', text: 'Lời kể cũ.', parts: [new Blob([new Uint8Array(bytes)])] },
      } satisfies LocalAudioDraft, owner);
    });
    db.close();
  }, { owner: viewerId, bytes: Array.from(pcm(1)) });
  await openStudio(page);
  const voices = page.getByRole('combobox', { name: 'Giọng tiếng Việt', exact: true });
  await expect(voices).toHaveValue('speechify:thanh-diep');
  await expect(voices.locator('option')).toHaveCount(4);
  await expect(page.getByRole('link', { name: 'Tải audio (.mp3)', exact: true })).toBeVisible();
  expect((await readDraft(page))?.speech?.voice).toBe('gemini:Charon');
  expect(commands).toEqual([]);

  await page.getByRole('button', { name: 'Tạo audio', exact: true }).click();
  await expect(page.getByText('Audio hoàn tất · Thanh Diệp · Nữ', { exact: true })).toBeVisible();
  expect(commands).toEqual([{ action: 'synthesize', text: 'Lời kể cũ.', voice: 'speechify:thanh-diep' }]);
  expect((await readDraft(page))?.speech?.voice).toBe('speechify:thanh-diep');
});
