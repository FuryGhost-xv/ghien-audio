import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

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
  const hero = page.locator('.spotlight-backdrop.is-active img');
  await expect(hero).toHaveAttribute('src', '/covers/preview-20261013/01.webp');
  await expect.poll(() => hero.evaluate((image: HTMLImageElement) => image.srcset)).toBe('');
  await expect.poll(() => hero.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  const thumbnail = page.locator('.spotlight-thumbnails button').nth(1);
  await thumbnail.click();
  await expect(thumbnail).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('heading', { name: 'Tất cả truyện', exact: true }).scrollIntoViewIfNeeded();
  const cardImage = page.locator('.all-novels-grid .cover img').first();
  await expect(cardImage).toHaveAttribute('src', '/covers/preview-20261013/01.webp');
  await expect.poll(() => cardImage.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth === 1024)).toBe(true);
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
  await expect(page.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeVisible();
  // Browser fetch uses the same secure localhost cookies as the logged-in UI.
  expect(await page.evaluate(async () => (await fetch('/api/admin/dashboard')).status)).toBe(403);
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Chào mừng trở lại' })).toBeVisible();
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
