import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: { preserveSymlinks: true, alias: { 'cloudflare:workers': fileURLToPath(new URL('./tests/support/cloudflare.ts', import.meta.url)) } },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts', 'tests/api/**/*.test.ts'],
    setupFiles: ['tests/support/setup.ts'],
    testTimeout: 15000,
    hookTimeout: 15000,
    fileParallelism: false,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html', 'lcov'],
      reportsDirectory: 'coverage',
      // All owned business modules remain in the denominator, including untested code.
      include: ['features/*/server/*.ts', 'features/*/domain/*.ts', 'db/compact-data.ts', 'db/storage.ts', 'server/*.ts', 'lib/utils.ts'],
      exclude: ['lib/*.d.ts', 'lib/connectors.ts', 'lib/connector-context.ts', 'features/admin/data/preview-novels.ts'],
      thresholds: { lines: 70, statements: 70, functions: 70, branches: 70 },
    },
  },
});
