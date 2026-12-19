import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import type { NovelDetail } from '../../features/novels/types';

test.beforeEach(async ({ page, baseURL }) => {
  if (baseURL !== 'http://127.0.0.1:3011') throw new Error('Browser tests may write only to disposable local QA.');
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.protocol.startsWith('http') && url.origin !== baseURL) return route.abort();
    return route.continue();
  });
});

test('E-DISCOVER: homepage, Vietnamese search, detail and unpublished audio', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Truyện mới cập nhật' })).toBeVisible();
  const selectedTitle = (await page.locator('.spotlight-thumbnails [aria-pressed="true"]').getAttribute('aria-label'))?.replace(/^Giới thiệu /, '');
  const catalog = await (await page.request.get('/api/catalog')).json() as { novels: { title: string; backgroundUrl?: string }[] };
  const backgroundUrl = catalog.novels.find(novel => novel.title === selectedTitle)?.backgroundUrl;
  expect(backgroundUrl).toBeTruthy();
  const hero = page.locator('.spotlight-backdrop.is-active img');
  await expect(hero).toHaveAttribute('src', backgroundUrl!);
  await expect.poll(() => hero.evaluate((image: HTMLImageElement) => image.srcset)).toBe('');
  await expect.poll(() => hero.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  const thumbnail = page.locator('.spotlight-thumbnails button').nth(1);
  await thumbnail.click();
  await expect(thumbnail).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('heading', { name: 'Tất cả truyện', exact: true }).scrollIntoViewIfNeeded();
  const card = page.locator('.all-novels-grid .novel-card').filter({ has: page.locator('.novel-card-title[href="/novels/10000000-0000-4000-8000-000000000001"]') });
  await card.scrollIntoViewIfNeeded();
  const cardImage = card.locator('.cover img');
  await expect(cardImage).toHaveAttribute('src', '/favicon.svg');
  await expect.poll(() => cardImage.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  await page.goto('/search?q=duong');
  await expect(page.getByRole('link', { name: /Đường đến bình minh/ }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: /Hành trình ngày mai/ })).toHaveCount(0);
  await page.goto('/novels/10000000-0000-4000-8000-000000000001');
  await expect(page.getByRole('heading', { name: 'Đường đến bình minh', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Chương audio đang được chuẩn bị' })).toBeVisible();
  await page.getByRole('tab', { name: 'Giới thiệu', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Giới thiệu truyện' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test('E-EMPTY: search empty state and recovery validation', async ({ page }) => {
  await page.goto('/search?q=khong-co-noi-dung-' + randomUUID());
  await expect(page.getByRole('heading', { name: /Chưa tìm thấy/ })).toBeVisible();
  await page.goto('/reset-password');
  await expect(page.getByText(/không hợp lệ|không đầy đủ|không có|thiếu/i).first()).toBeVisible();
});

test('E-ACCOUNT: register, persisted identity, logout and private admin denial', async ({ page }) => {
  await page.goto('/account');
  await page.getByRole('button', { name: 'Đăng ký', exact: true }).click();
  await page.getByLabel('Tên hiển thị', { exact: true }).fill('Người kiểm thử');
  await page.getByLabel('Email', { exact: true }).fill('e2e-' + randomUUID() + '@example.invalid');
  const password = 'Local-Only-' + randomUUID();
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByLabel(/Nhập lại mật khẩu|Xác nhận mật khẩu/).fill(password);
  await page.getByRole('button', { name: /Tạo tài khoản|Đăng ký/, exact: true }).last().click();
  const accountMenu = page.getByRole('button', { name: /^Menu tài khoản của / });
  await expect(accountMenu).toBeVisible();
  await page.reload();
  await expect(accountMenu).toBeVisible();
  await expect(page.getByRole('button', { name: 'Đăng xuất', exact: true })).toHaveCount(0);
  // Browser fetch uses the same secure localhost cookies as the logged-in UI.
  expect(await page.evaluate(async () => (await fetch('/api/admin/dashboard')).status)).toBe(403);
  await page.route('**/api/auth/logout', route => route.fulfill({
    status: 503, json: { error: { message: 'Tạm thời chưa thể đăng xuất.' } },
  }), { times: 1 });
  await accountMenu.click();
  const menu = page.getByRole('menu', { name: /^Menu tài khoản của / });
  const logout = menu.getByRole('menuitem', { name: 'Đăng xuất', exact: true });
  await expect(menu.getByRole('menuitem').last()).toHaveText('Đăng xuất');
  await logout.click();
  await expect(menu.getByRole('alert')).toHaveText('Tạm thời chưa thể đăng xuất.');
  await logout.click();
  await expect(page.getByRole('heading', { name: 'Chào mừng trở lại' })).toBeVisible();
  await expect(accountMenu).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('ghien-audio:identity:v1'))).toBe('guest');
  expect(await page.evaluate(async () => (await fetch('/api/admin/dashboard')).status)).toBe(401);
});

test('E-RESILIENCE: public content works with browser catalog API offline; private errors remain visible', async ({ page }) => {
  await page.route('**/api/catalog?*', route => route.abort('failed'));
  await page.goto('/search?q=duong');
  await expect(page.getByRole('link', { name: /Đường đến bình minh/ }).first()).toBeVisible();
  await page.route('**/api/auth/session', route => route.abort('failed'));
  await page.goto('/account');
  await expect(page.getByText(/Failed to fetch|fetch|tải|lỗi/i).first()).toBeVisible();
});

test('E-PLAYER: real MP3 playback, pause, seek and progress after reload', async ({ page }) => {
  await page.goto('/novels/10000000-0000-4000-8000-000000000003');
  await page.getByRole('button', { name: 'Phát chương 1: MP3 im lặng', exact: true }).click();
  const audio = page.getByTestId('global-audio');
  await expect.poll(async () => audio.evaluate((element: HTMLAudioElement) => !element.paused && element.currentTime > 0)).toBe(true);
  await page.getByRole('button', { name: 'Tạm dừng chương 1: MP3 im lặng', exact: true }).click();
  await expect.poll(async () => audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(true);
  await page.getByRole('button', { name: 'Mở trình phát: Audio im lặng kiểm thử', exact: true }).click();
  const seek = page.getByRole('slider', { name: 'Vị trí phát toàn màn hình', exact: true });
  await seek.fill('5');
  await expect.poll(async () => audio.evaluate((element: HTMLAudioElement) => element.currentTime)).toBeCloseTo(5, 0);
  await page.reload();
  await expect.poll(async () => audio.evaluate((element: HTMLAudioElement) => element.currentTime)).toBeGreaterThan(4);
  expect(await audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(true);
});

test('E-HISTORY: keeps the latest 20 chapters and removes older local progress', async ({ page }) => {
  const key = 'ghien-audio:progress:v1';
  const novelId = '10000000-0000-4000-8000-000000000003';
  const chapterId = '20000000-0000-4000-8000-000000000003';
  await page.addInitScript(({ key, novelId }) => {
    if (localStorage.getItem(key)) return;
    const chapters = Array.from({ length: 23 }, (_, index) => ({
      novel: { id: novelId, title: 'Truyện QA', sourceLanguage: 'vi' },
      chapter: { id: 'saved-' + index, title: 'Mục QA ' + index, number: 23 - index },
      positionSeconds: 5, durationSeconds: 20, updatedAt: new Date(Date.UTC(2026, 0, 23 - index)).toISOString(),
    }));
    localStorage.setItem(key, JSON.stringify(chapters));
  }, { key, novelId });
  const savedIds = () => page.evaluate(key => (
    JSON.parse(localStorage.getItem(key) ?? '[]') as { chapter: { id: string } }[]
  ).map(item => item.chapter.id), key);
  await page.goto('/history');
  const rows = page.locator('.history-list .progress-row');
  await expect(rows).toHaveCount(20);
  await expect(rows.first()).toContainText('Mục QA 0');
  await expect(rows.last()).toContainText('Mục QA 19');
  expect(await savedIds()).toEqual(Array.from({ length: 20 }, (_, index) => 'saved-' + index));

  await page.goto('/novels/' + novelId);
  await page.getByRole('button', { name: 'Phát chương 1: MP3 im lặng', exact: true }).click();
  const audio = page.getByTestId('global-audio');
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Tạm dừng chương 1: MP3 im lặng', exact: true }).click();
  await expect.poll(savedIds).toEqual([chapterId, ...Array.from({ length: 19 }, (_, index) => 'saved-' + index)]);
});

test('E-HISTORY-REMOVE: removes only the selected chapter and keeps it removed until replay', async ({ page }) => {
  const path = '/novels/10000000-0000-4000-8000-000000000003';
  const play = page.getByRole('button', { name: 'Phát chương 1: MP3 im lặng', exact: true });
  const pause = page.getByRole('button', { name: 'Tạm dừng chương 1: MP3 im lặng', exact: true });
  const audio = page.getByTestId('global-audio');
  await page.goto(path);
  await play.click();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime)).toBeGreaterThan(0);
  await pause.click();
  await page.evaluate(() => {
    const key = 'ghien-audio:progress:v1';
    const history = JSON.parse(localStorage.getItem(key) ?? '[]');
    const first = history[0];
    history.push({ ...first, chapter: { ...first.chapter, id: 'other-chapter', number: 2, title: 'Mục cần giữ' } });
    localStorage.setItem(key, JSON.stringify(history));
  });

  await page.goto('/history');
  const rows = page.locator('.history-list .progress-row');
  const removed = rows.filter({ hasText: 'MP3 im lặng' });
  const kept = rows.filter({ hasText: 'Mục cần giữ' });
  await expect(rows).toHaveCount(2);
  await removed.getByRole('button', { name: /^Tiếp tục nghe / }).click();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(false);
  await removed.getByRole('button', { name: /^Xóa chương 1 của / }).click();
  await expect(removed).toHaveCount(0);
  expect(await audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(false);
  await expect(kept).toBeVisible();
  await page.reload();
  await expect(rows).toHaveCount(1);
  await expect(kept).toBeVisible();
  await expect(removed).toHaveCount(0);

  await page.goto(path);
  await play.click();
  await pause.click();
  await page.goto('/history');
  await expect(rows).toHaveCount(2);
  await expect(removed).toBeVisible();
});

test('E-PLAYER-CHAPTERS: separates settings from a long queue and finds playable chapters', async ({ page }) => {
  const path = '/api/novels/10000000-0000-4000-8000-000000000003';
  const data = await (await page.request.get(path)).json() as NovelDetail;
  const [first] = data.chapters;
  const chapters = [first, ...Array.from({ length: 204 }, (_, index) => ({
    ...first, id: randomUUID(), number: index + 2, title: index === 203 ? 'Ngày kết thúc' : 'Chương QA ' + (index + 2),
  }))];
  await page.route('**' + path, route => route.fulfill({ json: { ...data, chapters } }));
  await page.addInitScript(({ novel, chapter }) => {
    const key = 'ghien-audio:progress:v1';
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify([
      { novel, chapter, positionSeconds: 5, durationSeconds: chapter.durationSeconds, updatedAt: new Date().toISOString() },
    ]));
  }, { novel: data.novel, chapter: first });
  await page.goto('/history');
  await page.getByRole('button', { name: /^Tiếp tục nghe / }).click();
  await page.getByRole('button', { name: 'Mở trình phát: Audio im lặng kiểm thử' }).click();
  const dialog = page.getByRole('dialog');
  const list = dialog.getByRole('region', { name: 'Danh sách chương' });
  const group = list.getByRole('combobox', { name: 'Nhóm chương trong trình phát' });
  const search = list.getByRole('searchbox', { name: 'Tìm chương trong trình phát' });
  await expect(list.getByRole('button')).toHaveCount(100);
  expect(await list.evaluate(panel => panel.getBoundingClientRect().top
    - panel.closest('dialog')!.querySelector('.refined-settings')!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(20);
  expect(await list.locator('.full-player-chapter-list').evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
  await group.selectOption('101');
  await expect(list.getByRole('button').first()).toContainText('101. Chương QA 101');
  await search.fill('205');
  await expect(list.getByRole('button')).toHaveCount(1);
  await expect(list.getByRole('button').first()).toContainText('205. Ngày kết thúc');
  await search.fill('ket thuc');
  await list.getByRole('button', { name: /205\. Ngày kết thúc/ }).click();
  await expect(list.getByRole('button', { name: /205\. Ngày kết thúc/ })).toHaveAttribute('aria-current', 'true');
  await search.clear();
  await expect(group).toHaveValue('201');
  await expect(list.getByRole('button')).toHaveCount(5);
});

test('E-LISTEN: counts 120 seconds of audio at 2× across reloads, excluding seeks and pauses', async ({ page }) => {
  const path = '/novels/10000000-0000-4000-8000-000000000003';
  const listenCount = async () => (await (await page.request.get('/api' + path)).json()).novel.listeningCount;
  const before = await listenCount();
  await page.goto(path);
  const chapter = page.getByRole('button', { name: 'Phát chương 1: MP3 im lặng', exact: true });
  await chapter.click();
  const audio = page.getByTestId('global-audio');
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime)).toBeGreaterThan(0);

  const requests: unknown[] = [];
  await page.route('**/api/listening/completed', async (route) => {
    requests.push(route.request().postDataJSON());
    await route.continue();
  });
  // Advance the media clock with events so the real reloads don't require minutes of playback.
  await audio.evaluate(async (element: HTMLAudioElement) => {
    const paused = new Promise(resolve => element.addEventListener('pause', resolve, { once: true }));
    element.pause();
    await paused;
    const fire = (type: string) => element.dispatchEvent(new Event(type));
    Object.defineProperties(element, {
      currentTime: { value: 0, writable: true },
      paused: { value: false, writable: true },
      readyState: { value: 4 },
      duration: { value: 1200 },
    });
    element.playbackRate = 2;
    fire('playing');
    element.currentTime = 60;
    fire('timeupdate'); // 60 seconds of audio after 30 seconds at 2×
    fire('seeking');
    element.currentTime = 500;
    fire('timeupdate');
    fire('seeked');
    element.currentTime = 529;
    fire('timeupdate'); // 89 seconds of audio in total
    Object.defineProperty(element, 'paused', { value: true });
    fire('pause');
    element.currentTime = 600;
    fire('timeupdate');
    fire('seeking');
    element.currentTime = 8;
    fire('seeked');
  });
  expect(requests).toHaveLength(0);
  await page.goto('/history');
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime)).toBe(8);
  const resume = page.getByRole('button', { name: 'Tiếp tục nghe Audio im lặng kiểm thử' });
  const savedRun = () => page.evaluate(() =>
    JSON.parse(localStorage.getItem('ghien-audio:progress:v1') || '[]')[0]?.listeningRun);
  const original = await savedRun();
  expect(original).toMatchObject({ sent: false });
  expect(original.seconds).toBeCloseTo(89, 0);

  const recorded = page.waitForResponse((response) =>
    response.url().endsWith('/api/listening/completed') && response.request().method() === 'POST');
  await resume.click();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(false);
  await audio.evaluate((element: HTMLAudioElement) => {
    const fire = (type: string) => element.dispatchEvent(new Event(type));
    Object.defineProperties(element, {
      currentTime: { value: 8, writable: true },
      paused: { value: false, writable: true },
      readyState: { value: 4 },
      duration: { value: 1200 },
    });
    element.playbackRate = 2;
    fire('playing');
    element.currentTime = 38;
    fire('timeupdate'); // 119 seconds of audio in total
  });
  expect(await listenCount()).toBe(before);
  await audio.evaluate((element: HTMLAudioElement) => {
    element.currentTime = 39; // 120 seconds of audio, one minute at 2×
    element.dispatchEvent(new Event('timeupdate'));
  });
  expect((await recorded).ok()).toBe(true);
  await audio.evaluate((element: HTMLAudioElement) => {
    element.dispatchEvent(new Event('seeking'));
    element.currentTime = 9;
    element.dispatchEvent(new Event('seeked'));
  });
  await page.reload();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime)).toBe(9);
  expect(await savedRun()).toMatchObject({ id: original.id, sent: true });
  await resume.click();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(false);
  await audio.evaluate((element: HTMLAudioElement) => {
    Object.defineProperties(element, {
      currentTime: { value: 9, writable: true },
      readyState: { value: 4 },
      duration: { value: 1200 },
    });
    element.dispatchEvent(new Event('playing'));
    element.currentTime = 600;
    element.dispatchEvent(new Event('timeupdate'));
  });
  expect(requests).toEqual([expect.objectContaining({ playbackId: original.id })]);
  expect(await listenCount()).toBe(before + 1);
});

test('E-LISTEN: counts finishing and replaying a short chapter, including after a reload', async ({ page }) => {
  const path = '/novels/10000000-0000-4000-8000-000000000003';
  const listenCount = async () => (await (await page.request.get('/api' + path)).json()).novel.listeningCount;
  const before = await listenCount();
  await page.goto(path);
  const audio = page.getByTestId('global-audio');
  const chapter = page.getByRole('button', { name: 'Phát chương 1: MP3 im lặng', exact: true });
  const waitForEnd = () => expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.ended)).toBe(true);

  await chapter.click();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime)).toBeGreaterThan(0);
  await audio.evaluate((element: HTMLAudioElement) => { element.currentTime = element.duration; });
  await waitForEnd();
  expect(await listenCount()).toBe(before);

  for (const expected of [before + 1, before + 2]) {
    await chapter.click();
    if (expected === before + 2) {
      await expect.poll(() => audio.evaluate((element: HTMLAudioElement) =>
        element.currentTime > 1 && element.currentTime < element.duration - 1)).toBe(true);
      await page.reload();
      await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime)).toBeGreaterThan(1);
      await chapter.click();
    }
    await audio.evaluate((element: HTMLAudioElement) => { element.playbackRate = 8; });
    await expect.poll(listenCount).toBe(expected);
    await waitForEnd();
  }

  await chapter.click();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.ended)).toBe(false);
  await audio.evaluate((element: HTMLAudioElement) => { element.currentTime = 5; });
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime)).toBeGreaterThanOrEqual(5);
  await page.getByRole('button', { name: 'Tạm dừng chương 1: MP3 im lặng', exact: true }).click();
  await page.reload();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime)).toBeGreaterThanOrEqual(5);
  await chapter.click();
  await audio.evaluate((element: HTMLAudioElement) => { element.playbackRate = 8; });
  await waitForEnd();
  expect(await listenCount()).toBe(before + 2);
});
