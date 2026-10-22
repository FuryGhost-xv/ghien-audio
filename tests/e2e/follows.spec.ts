import { test, expect, type Page } from '@playwright/test';

const novelId = '10000000-0000-4000-8000-000000000001';
const title = 'Đường đến bình minh';
test.beforeEach(async ({ page, baseURL }) => {
  if (baseURL !== 'http://127.0.0.1:3011') throw Error('Follow writes are allowed only in disposable local QA.');
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.protocol.startsWith('http') && url.origin !== baseURL ? route.abort() : route.continue();
  });
});
const cardFor = (page: Page, section: string) => page.locator(section + ' .novel-card').filter({ has: page.getByRole('link', { name: title, exact: true }) }).first();

test('E-FOLLOW-GUEST: heart replaces play, is available without audio and opens login', async ({ page }) => {
  await page.goto('/');
  const card = cardFor(page, '.all-novels-grid');
  const button = card.locator('.card-follow');
  await expect(button).toBeEnabled();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect(card.locator('.card-play')).toHaveCount(0);
  await expect(button.locator('svg')).toBeVisible();
  await expect(button.locator('.card-follower-count')).toHaveText(/\d/);
  await button.click();
  await expect(page).toHaveURL(/\/account$/);
});

test('E-FOLLOW-ACCOUNT: click updates duplicate cards, persists, syncs detail, unfollows and handles failure', async ({ page }, info) => {
  await page.goto('/account');
  // Reuse a seeded local account so the suite does not consume registration quotas.
  await page.getByLabel('Email', { exact: true }).fill('qa-admin@example.invalid');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('QA-Local-Only-2026!');
  await page.locator('form').getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeVisible();
  await page.goto('/');
  let card = cardFor(page, '.all-novels-grid'), heart = card.locator('.card-follow');
  await expect(heart).toBeEnabled();
  const count = Number(await heart.locator('.card-follower-count').textContent());
  await heart.click();
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  await expect(heart.locator('.card-follower-count')).toHaveText(String(count + 1));
  await expect(heart).toHaveCSS('color', 'rgb(244, 114, 182)');
  const recent = cardFor(page, '.recent-carousel');
  await expect(recent.locator('.card-follow')).toHaveAttribute('aria-pressed', 'true');
  await card.screenshot({ path: 'outputs/follow-' + info.project.name + '.png' });
  await page.reload();
  card = cardFor(page, '.all-novels-grid'); heart = card.locator('.card-follow');
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  await expect(heart.locator('.card-follower-count')).toHaveText(String(count + 1));

  await page.goto('/novels/' + novelId);
  await expect(page.getByRole('button', { name: 'Đang theo dõi', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.story-facts div').filter({ has: page.getByText('Theo dõi', { exact: true }) }).locator('dd')).toHaveText(String(count + 1));
  await page.getByRole('button', { name: 'Đang theo dõi', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Theo dõi', exact: true })).toHaveAttribute('aria-pressed', 'false');

  await page.goto('/');
  card = cardFor(page, '.all-novels-grid'); heart = card.locator('.card-follow');
  await expect(heart).toHaveAttribute('aria-pressed', 'false');
  await expect(heart.locator('.card-follower-count')).toHaveText(String(count));
  await page.route('**/api/library', route => route.request().method() === 'POST'
    ? route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { message: 'QA Không thể theo dõi.' } }) })
    : route.continue());
  await heart.click();
  await expect(card.getByRole('alert')).toHaveText('QA Không thể theo dõi.');
  await expect(heart).toHaveAttribute('aria-pressed', 'false');
  await expect(heart.locator('.card-follower-count')).toHaveText(String(count));
  await page.unroute('**/api/library');
  await heart.click();
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/following');
  const followed = page.locator('.novel-card').filter({ has: page.getByRole('link', { name: title, exact: true }) });
  await expect(followed).toBeVisible();
  await followed.locator('.card-follow').click();
  await expect(followed).toHaveCount(0);
});
