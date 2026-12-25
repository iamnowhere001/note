import { availableParallelism } from 'node:os';
import { defineConfig, devices } from '@playwright/test';

const PORT = 5392;
const BASE = `http://127.0.0.1:${PORT}/`;
const WORKERS = (() => {
  const raw = process.env.E2E_WORKERS;
  if (raw && /^[1-9]\d*$/.test(raw)) return Number(raw);
  if (process.env.GITHUB_ACTIONS) return 2;
  return Math.max(2, Math.min(4, availableParallelism() - 1));
})();

/**
 * 浏览器 E2E 配置（pnpm test:e2e / pnpm test:bench）；不在 pnpm verify 默认链路里（保持快速校验）。
 * 服务端用生产构建产物 + vite preview：比 dev server 按需编译快，也避免多 worker 并发时依赖预构建触发整页重载。
 */
export default defineConfig({
  testDir: '.',
  timeout: 90_000,
  expect: { timeout: 10_000, toHaveScreenshot: { maxDiffPixelRatio: 0.02, animations: 'disabled' } },
  fullyParallel: true,
  workers: WORKERS,
  reporter: [['list']],
  use: {
    baseURL: BASE,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command:
      `pnpm -w exec turbo run build --filter=@note/web --output-logs=errors-only && ` +
      `cd ../apps/web && node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port ${PORT} --strictPort --bypass-lock`,
    url: BASE,
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
});