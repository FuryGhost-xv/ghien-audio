import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }, info) => {
  test.skip(info.project.name !== 'desktop', 'Header search is hidden on mobile.');
  if (baseURL !== 'http://127.0.0.1:3011') throw Error('Local QA only.');
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.protocol.startsWith('http') && url.origin !== baseURL ? route.abort() : route.continue();
  });
});

test('E-SEARCH-INPUT: suggestions include authors, keep title priority and submit trimmed text', async ({ page }) => {
  await page.goto('/');
  const form = page.getByRole('search');
  const input = form.getByRole('combobox', { name: 'Tìm truyện, tác giả' });
  await expect(input).toHaveAttribute('maxlength', '300');
  await input.fill('  binh minh  ');
  const suggestions = form.locator('.search-suggest-list');
  await expect(suggestions.locator('strong').first()).toHaveText('Bình Minh');
  await expect(suggestions.getByText('Câu chuyện của tác giả', { exact: true })).toBeVisible();
  await form.getByRole('button', { name: 'Tìm', exact: true }).click();
  await expect(page.getByTestId('search-results').locator('.novel-card')).toHaveCount(4);
  expect(new URL(page.url()).searchParams.get('q')).toBe('binh minh');

  await page.goto('/');
  await input.fill('   ');
  await expect(suggestions).not.toBeVisible();
  await input.press('Enter');
  await expect(page).toHaveURL('http://127.0.0.1:3011/search');

  await page.goto('/');
  await input.fill('binh minh');
  await expect(suggestions.locator('strong').first()).toHaveText('Bình Minh');
  await input.press('Escape');
  await expect(suggestions).not.toBeVisible();
  await input.dispatchEvent('keydown', { key: 'Enter', keyCode: 229 });
  await expect(page).toHaveURL('http://127.0.0.1:3011/');
  await input.press('Enter');
  await expect(page.getByTestId('search-results').locator('.novel-card')).toHaveCount(4);
});

test('E-SEARCH-ERROR: failed suggestions still allow full search', async ({ page }) => {
  await page.route('**/api/catalog?q=*', route => route.fulfill({
    status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Gợi ý tạm thời không sẵn sàng.' }),
  }));
  await page.goto('/');
  const form = page.getByRole('search');
  await form.getByRole('combobox', { name: 'Tìm truyện, tác giả' }).fill('binh minh');
  await expect(form.getByRole('status')).toContainText('Chưa tải được gợi ý');
  await form.getByRole('option', { name: 'Tìm tất cả kết quả cho “binh minh”', exact: true }).click();
  await expect(page.getByTestId('search-results').locator('.novel-card')).toHaveCount(4);
});
