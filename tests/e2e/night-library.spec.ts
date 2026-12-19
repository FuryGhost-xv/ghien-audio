import { test, expect } from '@playwright/test';

test('E-NIGHT-LIBRARY: manage the migrated story and keep 150 upcoming chapters public after editing', async ({ page, baseURL }) => {
  if (baseURL !== 'http://127.0.0.1:3011') throw new Error('Disposable local QA only.');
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
  const row = page.getByRole('row').filter({ hasText: 'Thư Viện Sau Nửa Đêm' });
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: 'Chỉnh sửa', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Chỉnh sửa truyện', exact: true });
  await expect(editor.getByRole('region', { name: 'Ảnh bìa truyện', exact: true })).toBeVisible();
  await editor.getByRole('tab', { name: 'Chương audio', exact: true }).click();
  await expect(editor.locator('.admin-chapter-row')).toHaveCount(150);
  await editor.getByRole('button', { name: 'Sửa chương 1', exact: true }).click();
  await expect(editor.getByRole('combobox', { name: 'Hiển thị chương', exact: true })).toHaveValue('UPCOMING');
  await editor.getByLabel('Tên chương', { exact: true }).fill('Chương 1 đã chỉnh');
  await editor.getByRole('button', { name: 'Lưu chương sắp ra mắt', exact: true }).click();
  await expect(editor.getByText('Đã lưu chương sắp ra mắt.', { exact: true })).toBeVisible();
  await expect(editor.locator('.admin-chapter-row')).toHaveCount(150);
  await page.goto('/novels/8f034d17-114d-48bd-a9fd-1bcaf0000150');
  await expect(page.getByRole('heading', { name: 'Thư Viện Sau Nửa Đêm', exact: true })).toBeVisible();
  await expect(page.locator('.story-chapter-heading')).toContainText('0/150 chương có audio');
  await expect(page.getByRole('button', { name: 'Chương 1–100', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Chương 101–150', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Phát chương 1: Chương 1 đã chỉnh', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Chương 101–150', exact: true }).click();
  await expect(page.locator('.story-chapter-item')).toHaveCount(50);
});
