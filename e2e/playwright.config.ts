import { defineConfig, devices } from '@playwright/test';

const PORT = 5392;
const BASE = `http://127.0.0.1:${PORT}/`;

/** 浏览器 E2E 配置（pnpm test:e2e / pnpm test:bench）；不在 pnpm verify 默认链路里（保持快速校验） */
export default defineConfig({
  testDir: '.',
  timeout: 90_000,
  expect: { timeout: 10_000, toHaveScreenshot: { maxDiffPixelRatio: 0.02, animations: 'disabled' } },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: BASE,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: `cd ../apps/web && NOTE_VITE_CACHE_DIR=node_modules/.vite-e2e node node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${PORT} --strictPort --bypass-lock`,
    url: BASE,
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
});