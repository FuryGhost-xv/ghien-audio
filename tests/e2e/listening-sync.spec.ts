import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import type { Progress } from '../../features/listening/types';

test('E-HISTORY-SYNC: two signed-in browsers share a checkpoint and its playback ID', async ({ page, browser, baseURL }) => {
  if (baseURL !== 'http://127.0.0.1:3011') throw new Error('Browser tests may write only to disposable local QA.');
  const email = `history-${randomUUID()}@example.invalid`;
  const password = 'QA-Listening-Only-2026!';
  const headers = { origin: new URL(baseURL!).origin };
  const register = await page.request.post('/api/auth/register', {
    headers, data: { name: 'Người thử đồng bộ', email, password, importGuest: false },
  });
  expect(register.ok()).toBe(true);
  const { user } = await register.json() as { user: { id: string } };
  // API sign-in skips the browser identity written by the account form.
  const setDeviceIdentity = (id: string) => localStorage.setItem('ghien-audio:identity:v1', id);
  await page.addInitScript(setDeviceIdentity, user.id);
  const path = '/novels/10000000-0000-4000-8000-000000000003';
  const progress = () => page.evaluate(async () => {
    const response = await fetch('/api/listening/progress', { cache: 'no-store' });
    if (!response.ok) throw new Error('Progress status ' + response.status);
    const data = await response.json() as { items: Progress[] };
    return data.items;
  });
  const count = async () => (await (await page.request.get('/api' + path)).json()).novel.listeningCount as number;
  const before = await count();
  const currentTime = (element: HTMLAudioElement) => element.currentTime;
  const audio = page.getByTestId('global-audio');

  await page.goto(path);
  await page.getByRole('button', { name: 'Phát chương 1: MP3 im lặng', exact: true }).click();
  await expect.poll(() => audio.evaluate(currentTime)).toBeGreaterThan(1);
  await page.getByRole('button', { name: 'Tạm dừng chương 1: MP3 im lặng', exact: true }).click();
  await expect.poll(async () => (await progress())[0]?.positionSeconds ?? 0).toBeGreaterThan(1);
  const [saved] = await progress();
  expect(saved.listeningRun?.sent).toBe(false);

  const second = await browser.newContext({ baseURL });
  try {
    const login = await second.request.post('/api/auth/login', { headers, data: { email, password } });
    expect(login.ok()).toBe(true);
    await second.addInitScript(setDeviceIdentity, user.id);
    const other = await second.newPage();
    await other.goto('/history');
    await other.getByRole('button', { name: 'Tiếp tục nghe Audio im lặng kiểm thử' }).click();
    const resumed = other.getByTestId('global-audio');
    await expect.poll(() => resumed.evaluate(currentTime)).toBeGreaterThanOrEqual(saved.positionSeconds);
    const originalRun = saved.listeningRun!.id;
    await resumed.evaluate((element: HTMLAudioElement) => {
      const position = element.currentTime;
      Object.defineProperties(element, {
        currentTime: { value: position, writable: true },
        duration: { value: 240 },
        readyState: { value: 4 },
      });
      element.dispatchEvent(new Event('playing'));
      element.currentTime += 120;
      element.dispatchEvent(new Event('timeupdate'));
      element.pause();
    });
    await expect.poll(count).toBe(before + 1);
    await expect.poll(async () => (await progress())[0]?.listeningRun).toMatchObject({ id: originalRun, sent: true });
    const retry = await page.evaluate(async data => {
      const response = await fetch('/api/listening/completed', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
      });
      return response.status;
    }, { novelId: saved.novel.id, chapterId: saved.chapter.id, playbackId: originalRun });
    expect(retry).toBe(200);
    expect(await count()).toBe(before + 1);

    await other.getByRole('button', { name: /Xóa chương 1.*khỏi lịch sử nghe/ }).click();
    await expect.poll(progress).toEqual([]);
    await page.goto('/history');
    await expect(page.getByText('Chưa có chương nào trong lịch sử nghe.')).toBeVisible();
    expect(await count()).toBe(before + 1);
  } finally {
    await second.close();
  }
});
