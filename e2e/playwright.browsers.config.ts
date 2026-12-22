import { defineConfig, devices } from '@playwright/test';

const PORT = 5393;
const BASE = `http://127.0.0.1:${PORT}/`;

/** 跨浏览器（Chromium / Firefox / WebKit）OPFS 持久化验证：pnpm test:e2e:browsers */
export default defineConfig({
  testDir: '.',
  testMatch: 'cross-browser.spec.ts',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: BASE, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: {
    command: `cd ../apps/web && NOTE_VITE_CACHE_DIR=node_modules/.vite-e2e-browsers node node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${PORT} --strictPort --bypass-lock`,
    url: BASE,
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1200, height: 800 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1200, height: 800 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1200, height: 800 } } },
  ],
});