import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import type { AdminNovel } from '../../features/admin/types';

test.beforeEach(async ({ page, baseURL }) => {
  if (baseURL !== 'http://127.0.0.1:3011') throw Error('Disposable local QA only.');
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.protocol.startsWith('http') && url.origin !== baseURL ? route.abort() : route.continue();
  });
  await page.goto('/account');
  await page.getByLabel('Email', { exact: true }).fill('qa-admin@example.invalid');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('QA-Local-Only-2026!');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).last().click();
  await expect(page.getByRole('button', { name: /^Menu tài khoản của / })).toBeVisible();
  await page.goto('/admin');
  await page.getByRole('tab', { name: 'Quản lý truyện', exact: true }).click();
});

async function imageLoads(page: Page, selector: string) {
  await expect.poll(() => page.locator(selector).evaluate((image: HTMLImageElement) =>
    image.complete && image.naturalWidth > 0)).toBe(true);
}

test('E-ADMIN-COVER-NEW: upload original formats to a new hidden story, reopen and publish', async ({ page }, info) => {
  const title = `Ảnh bìa QA ${info.project.name}`;
  await page.getByRole('button', { name: 'Thêm truyện', exact: true }).click();
  const create = page.getByRole('dialog', { name: 'Thêm truyện mới' });
  await create.getByLabel('Tên truyện', { exact: true }).fill(title);
  await create.getByLabel('Tác giả', { exact: true }).fill('QA');
  await create.getByRole('button', { name: 'Tạo truyện', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Chỉnh sửa truyện', exact: true });
  await expect(editor).toContainText(title);
  const cover = editor.getByRole('region', { name: 'Ảnh đại diện truyện', exact: true });
  const webp = readFileSync('tests/fixtures/profile.webp');
  const formats = [
    { name: 'cover.png', mimeType: 'image/png', buffer: await sharp(webp).png().toBuffer() },
    { name: 'cover.jpg', mimeType: 'image/jpeg', buffer: await sharp(webp).jpeg().toBuffer() },
    { name: 'cover.webp', mimeType: 'image/webp', buffer: webp },
  ];
  const cookie = (await page.context().cookies()).map(item => `${item.name}=${item.value}`).join('; ');
  let saved: AdminNovel | undefined;
  for (const file of formats) {
    await cover.getByLabel('Chọn ảnh đại diện', { exact: true }).setInputFiles(file);
    const response = page.waitForResponse(r => r.request().method() === 'POST' && /\/api\/admin\/novels\/[^/]+\/cover$/.test(r.url()));
    await cover.getByRole('button', { name: 'Lưu ảnh đại diện', exact: true }).click();
    const uploaded = await response;
    expect(uploaded.status()).toBe(200);
    saved = (await uploaded.json()).novel;
    if (!saved?.coverUrl) throw Error('Upload did not attach the cover.');
    await expect(editor.getByText('Đã cập nhật ảnh đại diện.', { exact: true })).toBeVisible();
    await expect(cover.locator('img')).toHaveAttribute('src', new RegExp(`/api/admin/novels/${saved.id}/cover`));
    await imageLoads(page, '[aria-label="Ảnh đại diện truyện"] img');
    const privateImage = await page.request.get(`/api/admin/novels/${saved.id}/cover`, { headers: { cookie } });
    expect(privateImage.status()).toBe(200);
    expect(privateImage.headers()['content-type']).toBe(file.mimeType);
    expect(privateImage.headers()['cache-control']).toContain('private');
    expect(await privateImage.body()).toEqual(file.buffer);
    expect((await page.request.get(saved.coverUrl)).status()).toBe(404);
  }
  if (!saved?.coverUrl) throw Error('Missing saved story.');
  const id = saved.id, coverUrl = saved.coverUrl;
  const background = editor.getByRole('region', { name: 'Ảnh bìa truyện', exact: true });
  const landscape = await sharp({ create: { width: 320, height: 180, channels: 3, background: '#1c4f3b' } }).png().toBuffer();
  await background.getByLabel('Chọn ảnh bìa', { exact: true }).setInputFiles({ name: 'landscape.png', mimeType: 'image/png', buffer: landscape });
  const backgroundResponse = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith(`/api/admin/novels/${id}/background`));
  await background.getByRole('button', { name: 'Lưu ảnh bìa', exact: true }).click();
  const uploadedBackground = await backgroundResponse;
  expect(uploadedBackground.status()).toBe(200);
  const withBackground = (await uploadedBackground.json()).novel as AdminNovel;
  expect(withBackground.coverUrl).toBe(coverUrl);
  expect(withBackground.backgroundUrl).toBeTruthy();
  const backgroundUrl = withBackground.backgroundUrl!;
  await expect(editor.getByText('Đã cập nhật ảnh bìa.', { exact: true })).toBeVisible();
  await imageLoads(page, '[aria-label="Ảnh bìa truyện"] img');
  expect((await page.request.get(backgroundUrl)).status()).toBe(404);
  expect(await (await page.request.get(`/api/admin/novels/${id}/background`, { headers: { cookie } })).body()).toEqual(landscape);
  expect(await editor.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  await cover.screenshot({ path: info.outputPath('portrait-upload.png') });
  await background.screenshot({ path: info.outputPath('background-upload.png') });
  await editor.getByRole('button', { name: 'Đóng chỉnh sửa truyện', exact: true }).click();
  await page.reload();
  await page.getByRole('tab', { name: 'Quản lý truyện', exact: true }).click();
  const row = page.getByRole('row').filter({ hasText: title });
  await imageLoads(page, '.cloud-admin-table tbody tr:first-child .cover img');
  await row.getByRole('button', { name: 'Chỉnh sửa', exact: true }).click();
  await imageLoads(page, '[aria-label="Ảnh đại diện truyện"] img');
  await imageLoads(page, '[aria-label="Ảnh bìa truyện"] img');
  await editor.getByLabel('Hiển thị truyện trên website', { exact: true }).check();
  await editor.getByRole('button', { name: 'Lưu thông tin', exact: true }).click();
  await expect(editor.getByText('Đã lưu thông tin truyện.', { exact: true })).toBeVisible();
  const publicImage = await page.request.get(coverUrl);
  expect(publicImage.status()).toBe(200);
  expect(await publicImage.body()).toEqual(webp);
  const publicBackground = await page.request.get(backgroundUrl);
  expect(publicBackground.status()).toBe(200);
  expect(await publicBackground.body()).toEqual(landscape);
  await editor.getByRole('button', { name: 'Đóng chỉnh sửa truyện', exact: true }).click();
  await page.goto('/novels/' + id);
  await expect(page.locator('.story-poster img')).toHaveAttribute('src', coverUrl);
  await imageLoads(page, '.story-poster img');
  await expect(page.locator('.story-backdrop img')).toHaveAttribute('src', backgroundUrl);
  await imageLoads(page, '.story-backdrop img');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});

test('E-ADMIN-COVER-EDIT: retry a failed upload without losing drafted information', async ({ page }) => {
  const row = page.getByRole('row').filter({ hasText: 'Truyện quản trị QA' });
  await row.getByRole('button', { name: 'Chỉnh sửa', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Chỉnh sửa truyện', exact: true });
  const description = 'Mô tả đang chỉnh vẫn giữ nguyên sau khi thay ảnh.';
  await editor.getByLabel('Mô tả', { exact: true }).fill(description);
  const cover = editor.getByRole('region', { name: 'Ảnh đại diện truyện', exact: true });
  await cover.getByLabel('Chọn ảnh đại diện', { exact: true }).setInputFiles('tests/fixtures/profile.webp');
  let attempts = 0;
  await page.route('**/api/admin/novels/*/cover', route => {
    if (route.request().method() !== 'POST' || attempts++ > 0) return route.continue();
    return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Tải ảnh tạm thời thất bại.' } }) });
  });
  await cover.getByRole('button', { name: 'Lưu ảnh đại diện', exact: true }).click();
  await expect(cover.getByText('Tải ảnh tạm thời thất bại.', { exact: true })).toBeVisible();
  await expect(editor.getByLabel('Mô tả', { exact: true })).toHaveValue(description);
  await cover.getByRole('button', { name: 'Lưu ảnh đại diện', exact: true }).click();
  await expect(editor.getByText('Đã cập nhật ảnh đại diện.', { exact: true })).toBeVisible();
  await expect(editor.getByLabel('Mô tả', { exact: true })).toHaveValue(description);
  await editor.getByRole('button', { name: 'Lưu thông tin', exact: true }).click();
  await expect(editor.getByText('Đã lưu thông tin truyện.', { exact: true })).toBeVisible();
  expect(attempts).toBe(2);
});
