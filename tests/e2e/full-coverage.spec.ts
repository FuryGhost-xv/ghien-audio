import { test, expect, type Page, type TestInfo } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const password = 'QA-Local-Only-2026!';
const story = '/novels/10000000-0000-4000-8000-000000000001';
test.beforeEach(async ({ page, baseURL }) => {
  if (baseURL !== 'http://127.0.0.1:3011') throw Error('Writes are permitted only on disposable QA.');
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.protocol.startsWith('http') && url.origin !== baseURL ? route.abort() : route.continue();
  });
});
async function register(page: Page, info: TestInfo, purpose: string) {
  await page.goto('/account');
  await page.getByRole('button', { name: 'Đăng ký', exact: true }).click();
  await page.getByLabel('Tên hiển thị', { exact: true }).fill('QA Người đọc');
  await page.getByLabel('Email', { exact: true }).fill(`qa-${purpose}-${info.project.name}@example.invalid`);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByLabel(/Nhập lại mật khẩu|Xác nhận mật khẩu/).fill(password);
  await page.getByRole('button', { name: /Tạo tài khoản|Đăng ký/, exact: true }).last().click();
  await expect(page.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeVisible();
}
async function shot(page: Page, info: TestInfo, name: string) {
  if (!process.env.QA_SCREENSHOT_DIR) return;
  mkdirSync(process.env.QA_SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({ path: join(process.env.QA_SCREENSHOT_DIR, `${info.project.name}-${name}.png`), animations: 'disabled', fullPage: true });
}

test('E-PROFILE: profile name, biography, avatar, banner, badge and account menu', async ({ page }, info) => {
  await register(page, info, 'profile');
  await page.getByRole('button', { name: 'Chỉnh sửa hồ sơ', exact: true }).click();
  await page.getByLabel('Tên hiển thị', { exact: true }).fill('QA Đọc sách');
  await page.getByLabel('Giới thiệu', { exact: true }).fill('Hồ sơ QA riêng, kiểm tra giao diện.');
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  await expect(page.locator('.profile-identity h1')).toContainText('QA Đọc sách');
  await page.getByLabel('Chọn ảnh đại diện', { exact: true }).setInputFiles('tests/fixtures/profile.webp');
  await page.getByRole('button', { name: 'Lưu ảnh', exact: true }).click();
  await expect.poll(() => page.locator('.profile-avatar img').evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth === 512)).toBe(true);
  await page.getByLabel('Chọn ảnh bìa', { exact: true }).setInputFiles('tests/fixtures/profile.webp');
  await page.getByRole('button', { name: 'Lưu ảnh', exact: true }).click();
  await expect.poll(() => page.locator('.profile-banner > img').evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth === 1600)).toBe(true);
  await page.getByRole('button', { name: 'Đổi nhãn', exact: true }).click();
  await page.getByLabel('Mọt truyện', { exact: true }).check();
  await page.getByRole('button', { name: 'Lưu nhãn', exact: true }).click();
  await expect(page.getByText('Đã đổi nhãn cá nhân.', { exact: true })).toBeVisible();
  await shot(page, info, 'profile');
  await page.getByRole('button', { name: 'Menu tài khoản của QA Đọc sách', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Hồ sơ người dùng', exact: true })).toBeVisible();
  await page.getByRole('menuitem', { name: 'Hồ sơ người dùng', exact: true }).click();
  await page.reload();
  await expect(page.locator('.profile-identity h1')).toContainText('QA Đọc sách');
  await expect(page.locator('.profile-identity p')).toHaveText('Hồ sơ QA riêng, kiểm tra giao diện.');
});

test('E-LIBRARY: follow, save, create list, choose stories, rename and delete through dialogs', async ({ page }, info) => {
  await register(page, info, 'library');
  await page.goto(story);
  await page.getByRole('button', { name: 'Theo dõi', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Đang theo dõi', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Lưu truyện', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Đã lưu truyện', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/following');
  await expect(page.getByRole('link', { name: 'Đường đến bình minh', exact: true })).toBeVisible();
  await page.goto('/library');
  await page.getByRole('button', { name: 'Tạo danh sách', exact: true }).click();
  await page.getByLabel('Tên danh sách', { exact: true }).fill('QA Danh sách');
  await shot(page, info, 'list-dialog');
  await page.getByRole('dialog').getByRole('button', { name: 'Tạo danh sách', exact: true }).click();
  await page.getByRole('button', { name: 'Chọn truyện', exact: true }).first().click();
  await page.getByRole('checkbox', { name: /Đường đến bình minh/ }).check();
  await page.getByRole('button', { name: 'Lưu danh sách', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Đường đến bình minh', exact: true })).toBeVisible();
  await shot(page, info, 'library');
  await page.getByRole('button', { name: 'Đổi tên', exact: true }).click();
  await page.getByLabel('Tên danh sách', { exact: true }).fill('QA Nghe tối');
  await page.getByRole('button', { name: 'Lưu tên', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'QA Nghe tối', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Xóa danh sách', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Xóa danh sách', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'QA Nghe tối', exact: true })).toHaveCount(0);
});

test('E-COMMENTS: create, reply, edit, remove and undo in the story and personal page', async ({ page, browser }, info) => {
  await register(page, info, 'comments');
  await page.goto(story);
  const body = `Bình luận QA ${info.project.name}`;
  await page.getByPlaceholder('Bạn nghĩ gì về câu chuyện này?').fill(body);
  await page.getByRole('button', { name: 'Gửi bình luận', exact: true }).click();
  const item = page.locator('.comment-feed > .comment-item').first();
  await expect(item.locator('.comment-body').first()).toHaveText(body);
  await expect(item).toBeVisible();
  const replyContext = await browser.newContext({ baseURL: 'http://127.0.0.1:3011' });
  try {
    const replyPage = await replyContext.newPage();
    await register(replyPage, info, 'reply');
    await replyPage.goto(story);
    const parent = replyPage.locator('.comment-item').filter({ has: replyPage.locator('.comment-body', { hasText: body }) }).first();
    await parent.getByRole('button', { name: 'Trả lời', exact: true }).click();
    await parent.locator('form textarea').fill('Phản hồi QA');
    await parent.getByRole('button', { name: 'Gửi phản hồi', exact: true }).click();
    await expect(parent.locator('.comment-replies')).toContainText('Phản hồi QA');
  } finally { await replyContext.close(); }
  await page.reload();
  await item.getByRole('button', { name: 'Xem 1 phản hồi', exact: true }).click();
  await expect(item.locator('.comment-replies')).toContainText('Phản hồi QA');
  await shot(page, info, 'comments');
  await item.locator('.comment-menu-trigger').first().click();
  await item.getByRole('menuitem', { name: 'Chỉnh sửa', exact: true }).click();
  await item.getByLabel('Chỉnh sửa bình luận', { exact: true }).fill(body + ' đã sửa');
  await item.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  await expect(item.locator('.comment-body').first()).toHaveText(body + ' đã sửa');
  await item.locator('.comment-menu-trigger').first().click();
  await item.getByRole('menuitem', { name: 'Gỡ bình luận', exact: true }).click();
  await page.getByRole('button', { name: 'Hoàn tác gỡ bình luận', exact: true }).click();
  await expect(page.locator('.comment-body', { hasText: body + ' đã sửa' })).toBeVisible();
  await page.goto('/comments');
  await expect(page.locator('.comment-body', { hasText: body + ' đã sửa' })).toBeVisible();
});

test('E-PRODUCTION-UI: show the completed translation without reloading', async ({ page }, info) => {
  await page.goto('/account');
  await page.getByLabel('Email', { exact: true }).fill('qa-admin@example.invalid');
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).last().click();
  await expect(page.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeVisible();

  const translation = 'Thần Nông dùng roi đỏ quất lên trăm loại cỏ.';
  let project = {
    id: '20000000-0000-4000-8000-000000000001',
    novelId: '10000000-0000-4000-8000-000000000001',
    novelTitle: 'Truyện dịch QA',
    chapterId: '30000000-0000-4000-8000-000000000001',
    chapterNumber: 8,
    title: 'Chương thử giao diện',
    sourceLanguage: 'Tiếng Trung',
    sourceText: '神農以赭鞭鞭百草。',
    translatedText: '', voice: 'cosyvoice', voiceInstructions: '', status: 'DRAFT',
    audioReady: false, durationSeconds: 0, translatedChunks: 0, totalChunks: 1,
    voicedParts: 0, totalParts: 0, lastError: '', createdAt: '', updatedAt: '',
  };
  await page.route('**/api/admin/production*', async route => {
    const request = route.request();
    if (request.method() === 'POST') {
      project = { ...project, translatedText: translation, translatedChunks: 1, status: 'TRANSLATED' };
      return route.fulfill({ json: { project, message: 'Đã dịch xong toàn bộ chương.', done: true } });
    }
    const detail = new URL(request.url()).searchParams.has('id');
    return route.fulfill({
      json: detail
        ? { configured: true, voiceConfigured: false, project }
        : { configured: true, voiceConfigured: false, translationProviders: { groq: true, gemini: true }, projects: [project] },
    });
  });

  await page.goto('/admin');
  await page.getByRole('tab', { name: 'Dịch & lồng giọng', exact: true }).click();
  await page.getByRole('button', { name: /Truyện dịch QA/ }).click();
  await page.getByRole('button', { name: 'Dịch toàn bộ chương', exact: true }).click();
  await expect(page.locator('.production-translation textarea')).toHaveValue(translation);
  await shot(page, info, 'production-translation');
});

test('E-ADMIN: edit multi-genre metadata, upload MP3 and publish a chapter without local studio', async ({ page }, info) => {
  await page.goto('/account');
  await page.getByLabel('Email', { exact: true }).fill('qa-admin@example.invalid');
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).last().click();
  await expect(page.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeVisible();
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Chọn truyện ưu tiên', exact: true })).toBeVisible();
  await shot(page, info, 'admin-home');
  await page.getByRole('tab', { name: 'Dịch & lồng giọng', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tạo chương mới', exact: true })).toBeVisible();
  await expect(page.getByText('Chưa cấu hình Groq hoặc Gemini trên Site.', { exact: false })).toBeVisible();
  await page.getByRole('tab', { name: 'Quản lý truyện', exact: true }).click();
  await page.getByRole('button', { name: 'Thêm truyện', exact: true }).click();
  const create = page.getByRole('dialog', { name: 'Thêm truyện mới' });
  await create.getByLabel('Tên truyện', { exact: true }).fill(`Truyện mới QA ${info.project.name}`);
  await create.getByLabel('Tác giả', { exact: true }).fill('Tác giả QA');
  await create.getByRole('button', { name: 'Tạo truyện', exact: true }).click();
  const createdEditor = page.locator('.cloud-admin-editor[role=dialog]');
  await expect(createdEditor).toContainText(`Truyện mới QA ${info.project.name}`);
  await createdEditor.getByRole('tab', { name: 'Chương audio', exact: true }).click();
  await createdEditor.getByRole('button', { name: 'Thêm chương', exact: true }).click();
  await createdEditor.getByLabel('Tên chương', { exact: true }).fill('Chương nháp QA');
  await createdEditor.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await expect(createdEditor.locator('.admin-chapter-row').filter({ hasText: 'Chương nháp QA' })).toContainText('Bản nháp');
  await createdEditor.getByRole('button', { name: 'Đóng chỉnh sửa truyện', exact: true }).click();
  await page.getByRole('row').filter({ hasText: 'Truyện quản trị QA' }).getByRole('button', { name: 'Chỉnh sửa', exact: true }).click();
  const editor = page.locator('.cloud-admin-editor[role=dialog]');
  await expect(editor).toBeVisible();
  await editor.locator('textarea').fill('Thông tin truyện được chỉnh trên cloud trong QA.');
  const genre = editor.getByRole('button', { name: 'Kiếm hiệp', exact: true });
  if (await genre.getAttribute('aria-pressed') !== 'true') await genre.click();
  await editor.getByRole('button', { name: 'Lưu thông tin', exact: true }).click();
  await expect(editor.getByText('Đã lưu thông tin truyện.', { exact: true })).toBeVisible();
  await shot(page, info, 'admin-editor');
  await editor.getByRole('tab', { name: 'Chương audio', exact: true }).click();
  const number = info.project.name === 'desktop' ? 0 : 1;
  await editor.getByRole('button', { name: number === 0 ? '+ Chương 0 nghe thử' : 'Thêm chương', exact: true }).click();
  await editor.getByLabel('Số chương', { exact: true }).fill(String(number));
  const title = `Chương QA ${info.project.name}`;
  await editor.getByLabel('Tên chương', { exact: true }).fill(title);
  await editor.getByLabel('Tệp audio MP3', { exact: true }).setInputFiles('tests/fixtures/silence.mp3');
  await editor.getByRole('combobox', { name: 'Hiển thị chương', exact: true }).selectOption('PUBLISHED');
  await editor.getByRole('button', { name: 'Lưu và xuất bản', exact: true }).click();
  await expect(editor.locator('.admin-chapter-row').filter({ hasText: title })).toContainText('Đã xuất bản');
  await page.goto('/novels/10000000-0000-4000-8000-000000000004');
  await page.getByRole('searchbox', { name: 'Tìm chương', exact: true }).fill(title);
  await page.getByRole('button', { name: `Phát chương ${number}: ${title}`, exact: true }).click();
  await expect.poll(() => page.getByTestId('global-audio').evaluate((audio: HTMLAudioElement) => !audio.paused && audio.currentTime > 0)).toBe(true);
  await page.getByRole('button', { name: `Tạm dừng chương ${number}: ${title}`, exact: true }).click();
  await expect(page.locator('.story-genres')).toContainText('Kiếm hiệp');
});

test('E-ROUTES: all public page entrypoints, desktop/mobile layout and no uncaught errors', async ({ page }, info) => {
 const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
 for(const path of ['/', '/search', '/account', '/forgot-password', '/reset-password', '/following', '/library', '/history', '/comments', '/admin', '/novels/10000000-0000-4000-8000-000000000001']) {
  const response = await page.goto(path); expect(response?.status()).toBe(200);
  await expect(page.locator('#main-content')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  if(path==='/' || path==='/search') await shot(page,info,path==='/'?'home':'search');
 }
 expect(errors).toEqual([]);
});
