import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('admin assigns a contributor and the contributor sees only their workspace', async ({ page, browser, baseURL }) => {
  if (baseURL !== 'http://127.0.0.1:3011') throw new Error('Role changes must use disposable QA.');
  const contributor = await browser.newContext({ baseURL });
  try {
    const email = 'contributor-' + randomUUID() + '@example.invalid';
    const registered = await contributor.request.post('/api/auth/register', {
      headers: { Origin:baseURL },
      data: { email, password:'QA-Local-Contributor-2026!', name:'Cộng tác viên QA' },
    });
    expect(registered.ok()).toBe(true);

    await page.goto('/account');
    await page.getByLabel('Email',{exact:true}).fill('qa-admin@example.invalid');
    await page.getByLabel('Mật khẩu',{exact:true}).fill('QA-Local-Only-2026!');
    await page.locator('button.auth-submit').click();
    await expect(page.getByRole('button', { name: /^Menu tài khoản của / })).toBeVisible();
    await page.goto('/admin');
    await page.getByRole('tab',{name:'Quản lý tài khoản',exact:true}).click();
    await page.getByRole('searchbox',{name:'Tìm tài khoản'}).fill(email);
    await page.getByRole('button',{name:'Tìm',exact:true}).click();
    await page.getByRole('row',{name:new RegExp(email)}).getByRole('button',{name:'Đổi vai trò'}).click();
    await page.getByRole('combobox',{name:'Vai trò của '+email}).selectOption('CONTRIBUTOR');
    await page.getByRole('button',{name:'Lưu vai trò'}).click();
    await expect(page.getByRole('status').filter({hasText:'Đã lưu vai trò.'})).toBeVisible();

    const staffPage = await contributor.newPage();
    await staffPage.goto('/admin');
    const tabs = staffPage.getByRole('tablist',{name:'Các phần quản trị'});
    await expect(tabs.getByRole('tab')).toHaveText(['Truyện của tôi','Dịch & lồng giọng']);
    await expect(staffPage.getByRole('button',{name:'Chỉnh sửa',exact:true})).toHaveCount(0);
    await staffPage.getByRole('button',{name:'Thêm truyện',exact:true}).click();
    await staffPage.getByRole('textbox',{name:'Tên truyện',exact:true}).fill('Truyện cộng tác viên QA');
    await staffPage.getByRole('button',{name:'Tạo truyện',exact:true}).click();
    await staffPage.getByRole('button',{name:'Đóng chỉnh sửa truyện'}).click();
    await expect(staffPage.getByRole('row',{name:/Truyện cộng tác viên QA/})).toBeVisible();
    await expect(staffPage.getByRole('button',{name:'Xóa',exact:true})).toHaveCount(0);
    await tabs.getByRole('tab',{name:'Dịch & lồng giọng'}).click();
    await expect(staffPage.getByRole('heading',{name:'Dịch và tạo audio',exact:true})).toBeVisible();
  } finally {
    await contributor.close();
  }
});
