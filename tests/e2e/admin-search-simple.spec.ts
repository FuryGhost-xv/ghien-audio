import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
  if (baseURL !== 'http://127.0.0.1:3011') throw new Error('Only disposable local QA is allowed.');
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.protocol.startsWith('http') && url.origin !== baseURL ? route.abort() : route.continue();
  });
});

test('E-ADMIN-SEARCH: separate tab queries and Vietnamese search for stories, genres and chapters', async ({ page }) => {
  await page.goto('/account');
  await page.getByLabel('Email', { exact: true }).fill('qa-admin@example.invalid');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('QA-Local-Only-2026!');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).last().click();
  await expect(page.getByRole('button', { name: /^Menu tài khoản của / })).toBeVisible();
  await page.goto('/admin');

  const home = page.getByRole('tabpanel', { name: 'Truyện mới cập nhật', exact: true });
  await home.getByRole('searchbox', { name: 'Tìm truyện', exact: true }).fill('  duong   den  ');
  await expect(home.locator('.cloud-admin-selection-row')).toHaveCount(1);
  await expect(home.locator('.cloud-admin-selection-row')).toContainText('Đường đến bình minh');

  await page.getByRole('tab', { name: 'Quản lý truyện', exact: true }).click();
  const novels = page.getByRole('tabpanel', { name: 'Quản lý truyện', exact: true });
  const search = novels.getByRole('searchbox', { name: 'Tìm truyện', exact: true });
  await expect(search).toHaveValue('');
  await search.fill('  hanh   trinh  ');
  await expect(novels.locator('tbody tr')).toHaveCount(1);
  await expect(novels.locator('tbody tr')).toContainText('Hành trình ngày mai');
  await novels.getByRole('combobox', { name: 'Hiển thị', exact: true }).selectOption('hidden');
  await expect(novels.getByRole('heading', { name: 'Không tìm thấy truyện', exact: true })).toBeVisible();

  await page.getByRole('tab', { name: 'Truyện mới cập nhật', exact: true }).click();
  await expect(home.getByRole('searchbox', { name: 'Tìm truyện', exact: true })).toHaveValue('  duong   den  ');
  await expect(home.locator('.cloud-admin-selection-row')).toHaveCount(1);
  await page.getByRole('tab', { name: 'Quản lý truyện', exact: true }).click();
  await expect(search).toHaveValue('  hanh   trinh  ');
  await novels.getByRole('combobox', { name: 'Hiển thị', exact: true }).selectOption('all');
  await search.fill('  audio   im lang  ');
  await novels.getByRole('button', { name: 'Chỉnh sửa', exact: true }).click();

  const editor = page.getByRole('dialog');
  await editor.getByRole('searchbox', { name: 'Tìm thể loại', exact: true }).fill('  tien   hiep  ');
  await expect(editor.locator('.admin-genre-options button')).toHaveCount(1);
  await expect(editor.locator('.admin-genre-options button')).toHaveText('Tiên hiệp');
  await editor.getByRole('tab', { name: 'Chương audio', exact: true }).click();
  await editor.getByRole('searchbox', { name: 'Tìm chương trong admin', exact: true }).fill('  im   lang  ');
  await expect(editor.locator('.admin-chapter-row')).toHaveCount(1);
  await expect(editor.locator('.admin-chapter-row')).toContainText('MP3 im lặng');
});

test('E-GENRE-LINK: story genre opens an actual genre filter', async ({ page }) => {
  await page.goto('/novels/10000000-0000-4000-8000-000000000003');
  await page.getByRole('searchbox', { name: 'Tìm chương', exact: true }).fill('  im   lang  ');
  await expect(page.locator('.story-chapter-item')).toHaveCount(1);
  await expect(page.locator('.story-chapter-item')).toContainText('MP3 im lặng');
  await page.locator('.story-info .story-genres').getByRole('link', { name: 'Tiên hiệp', exact: true }).click();
  await expect(page).toHaveURL(/\/search\?genre=/);
  const params = new URL(page.url()).searchParams;
  expect(params.getAll('genre')).toEqual(['Tiên hiệp']);
  expect(params.has('q')).toBe(false);
});
