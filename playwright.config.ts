import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:3011';
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30000,
  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'outputs/e2e-results.json' }]],
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' } },
  ],
  webServer: {
    command: 'node scripts/prepare-e2e.mjs && node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js dev --config dist/server/wrangler.json --local --persist-to .qa/state --ip 127.0.0.1 --port 3011 --inspector-port 0',
    url: baseURL + '/api/health',
    timeout: 120000,
    reuseExistingServer: false,
  },
});
