import { expect, test, type Page } from '@playwright/test';

// Test-only catalog and a valid PCM WAV exercise the real HTMLAudioElement.
// Nothing is seeded into the application's catalog or production database.
const novelId = '11111111-1111-4111-8111-111111111111';
const novel = {
  id: novelId,
  title: 'Hành trình kiểm thử',
  alternativeTitle: 'Test Journey',
  author: 'E2E fixture',
  sourceLanguage: 'en',
  description: 'Nội dung chỉ dành cho kiểm thử trình phát.',
  coverUrl: null,
  genres: ['Phiêu lưu'],
  tags: ['kiểm thử'],
  status: 'ONGOING',
  chapterCount: 2,
  totalDurationSeconds: 120,
  listeningCount: 0,
  followers: 0,
};
const chapters = [1, 2].map((number) => ({
  id: `${number + 1}1111111-1111-4111-8111-111111111111`,
  novelId,
  number,
  title: `Chặng đường ${number}`,
  status: 'PUBLISHED',
  durationSeconds: 60,
  audioUrl: `/__test-audio.wav?chapter=${number}`,
  publishedAt: '2026-09-01T00:00:00.000Z',
}));
function silentWav() {
  const sampleRate = 8000;
  const dataLength = sampleRate * 2 * 60;
  const buffer = Buffer.alloc(44 + dataLength);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataLength, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataLength, 40);
  return buffer;
}
async function interceptCatalog(page: Page) {
  const progress: { chapterId: string; positionSeconds: number }[] = [];
  const wav = silentWav();
  await page.route('**/__test-audio.wav?*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'audio/wav',
      body: wav,
      headers: { 'Accept-Ranges': 'bytes' },
    }),
  );
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    let body: unknown;
    if (path === '/api/catalog') body = { novels: [novel] };
    else if (path === `/api/novels/${novelId}`) body = { novel, chapters };
    else if (path === '/api/progress' && request.method() === 'POST') {
      progress.push(request.postDataJSON() as { chapterId: string; positionSeconds: number });
      body = { ok: true };
    } else if (path === '/api/progress') body = { items: [] };
    else if (path === '/api/library') body = { favorites: [], following: [] };
    else if (path === '/api/auth/session') body = { user: null };
    else
      return route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Unexpected test endpoint' }),
      });
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(body),
    });
  });
  return progress;
}

test('real audio persists across navigation, saves progress, and resumes after reload', async ({
  page,
}) => {
  const progress = await interceptCatalog(page);
  await page.goto(`/novels/${novelId}`);
  await expect(page.getByRole('heading', { name: novel.title, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Nghe ngay', exact: true }).click();
  const audio = page.getByTestId('global-audio');
  await expect
    .poll(() =>
      audio.evaluate((element: HTMLAudioElement) => !element.paused && element.readyState >= 2),
    )
    .toBe(true);
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.duration)).toBe(60);
  const seek = page.getByRole('slider', { name: 'Vị trí phát', exact: true });
  await seek.focus();
  await seek.press('Home');
  await seek.press('PageUp');
  await expect
    .poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime))
    .toBeGreaterThan(2);
  await audio.evaluate((element) => {
    element.dataset.instance = 'preserved';
  });
  const before = await audio.evaluate((element: HTMLAudioElement) => element.currentTime);
  await page
    .getByRole('navigation', { name: 'Điều hướng chính', exact: true })
    .getByRole('link', { name: 'Tìm kiếm', exact: true })
    .click();
  await expect(page).toHaveURL(/\/search$/);
  await expect(audio).toHaveAttribute('data-instance', 'preserved');
  await expect
    .poll(() =>
      audio.evaluate(
        (element: HTMLAudioElement, earlier: number) =>
          !element.paused && element.currentTime >= earlier,
        before,
      ),
    )
    .toBe(true);
  await page
    .locator('.global-player')
    .getByRole('button', { name: 'Tạm dừng', exact: true })
    .click();
  await expect.poll(() => progress.some((item) => item.positionSeconds > 2)).toBe(true);
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem('ghien-audio:player:v1') || '{}').position as number,
      ),
    )
    .toBeGreaterThan(2);
  await page.reload();
  await expect
    .poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime))
    .toBeGreaterThan(2);
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(true);
  await expect(page.locator('.global-player')).toContainText(novel.title);
});

test('mobile player opens accessibly, changes chapter and settings without horizontal overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await interceptCatalog(page);
  await page.goto(`/novels/${novelId}`);
  await page.getByRole('button', { name: 'Nghe ngay', exact: true }).click();
  const audio = page.getByTestId('global-audio');
  await expect
    .poll(() => audio.evaluate((element: HTMLAudioElement) => !element.paused))
    .toBe(true);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);
  await page.getByRole('button', { name: `Mở trình phát: ${novel.title}`, exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('combobox', { name: 'Tốc độ phát', exact: true }).selectOption('1.5');
  await expect
    .poll(() => audio.evaluate((element: HTMLAudioElement) => element.playbackRate))
    .toBe(1.5);
  await dialog.getByRole('combobox', { name: 'Hẹn giờ ngủ', exact: true }).selectOption('15');
  await expect(dialog).toContainText('Dừng sau khoảng 15 phút.');
  await dialog.getByRole('button', { name: 'Chương tiếp theo', exact: true }).click();
  await expect(audio).toHaveAttribute('src', chapters[1]!.audioUrl);
  await dialog.getByRole('button', { name: 'Thu nhỏ trình phát', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await page
    .getByRole('navigation', { name: 'Điều hướng di động', exact: true })
    .getByRole('link', { name: 'Thư viện', exact: true })
    .click();
  await expect(page).toHaveURL(/\/library$/);
  await expect
    .poll(() => audio.evaluate((element: HTMLAudioElement) => !element.paused))
    .toBe(true);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);
});

test('unpublished catalog is an honest empty state', async ({ page }) => {
  await interceptCatalog(page);
  await page.route('**/api/catalog*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ novels: [] }),
    }),
  );
  await page.goto('/');
  await expect(
    page.getByRole('heading', {
      name: 'Những câu chuyện đầu tiên đang chờ được cất lời',
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByTestId('global-audio')).not.toHaveAttribute('src');
  await expect(page.locator('.novel-card')).toHaveCount(0);
});
