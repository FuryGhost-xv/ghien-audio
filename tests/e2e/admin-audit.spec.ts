import { expect, test } from '@playwright/test';

test('Lịch sử chỉnh sửa hiển thị thao tác thật và lọc sau khi gửi biểu mẫu', async ({ page }, info) => {
  await page.goto('/account');
  await page.getByLabel('Email', { exact: true }).fill('qa-admin@example.invalid');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('QA-Local-Only-2026!');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).last().click();
  await expect(page.getByRole('button', { name: /^Menu tài khoản của / })).toBeVisible();

  await page.goto('/admin');
  await page.getByRole('tab', { name: 'Quản lý truyện', exact: true }).click();
  await page.getByRole('button', { name: 'Thêm truyện', exact: true }).click();
  const title = 'Truyện nhật ký ' + info.project.name;
  const create = page.getByRole('dialog', { name: 'Thêm truyện mới' });
  await create.getByLabel('Tên truyện', { exact: true }).fill(title);
  await create.getByLabel('Tác giả', { exact: true }).fill('QA');
  await create.getByRole('button', { name: 'Tạo truyện', exact: true }).click();
  const editor = page.locator('.cloud-admin-editor[role=dialog]');
  await expect(editor).toContainText(title);
  await editor.getByRole('button', { name: 'Đóng chỉnh sửa truyện', exact: true }).click();

  await page.getByRole('tab', { name: 'Lịch sử chỉnh sửa', exact: true }).click();
  const table = page.getByRole('table', { name: 'Nhật ký chỉnh sửa' });
  await expect(table.getByRole('columnheader')).toHaveCount(7);
  const row = table.getByRole('row').filter({ hasText: title });
  await expect(row.getByRole('cell').first()).toHaveText('QA Quản trị');
  expect(await row.locator('time').innerText()).toMatch(/^\d{2}:\d{2}:\d{2}\n\d{1,2}\/\d{1,2}\/\d{2}$/);
  await row.locator('summary').click();
  await expect(row.locator('dd').filter({ hasText: /Sau QA$/ })).toBeVisible();
  // The table scrolls within its own container on small screens.
  expect(await table.evaluate(element => element.parentElement!.clientWidth <= window.innerWidth)).toBe(true);

  await page.getByLabel('Tìm trong nhật ký').fill('không khớp nhật ký');
  await expect(row).toBeVisible();
  await page.getByRole('button', { name: 'Lọc', exact: true }).click();
  await expect(page.getByText('Không tìm thấy bản ghi.')).toBeVisible();
  await page.getByRole('button', { name: 'Đặt lại', exact: true }).click();
  await expect(row).toBeVisible();
});
