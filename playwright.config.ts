import { defineConfig } from '@playwright/test';

const PORT = 8787;
const baseURL = `http://127.0.0.1:${PORT}`;

// End-to-end tests drive the real built app on the Cloudflare Workers runtime (wrangler dev), so device sync
// runs against the real Worker and Durable Object. The TCGdex API is replaced with saved fixtures.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL,
    viewport: { width: 390, height: 844 },
    trace: 'off',
    // Only needed when the installed Playwright browsers don't match this package's version.
    ...(process.env.PW_CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH } } : {}),
  },
  webServer: {
    command: `npm run build && npx wrangler dev --port ${PORT} --ip 127.0.0.1`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
