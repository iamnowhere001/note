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
    // 移动视口（Pixel 7：412×839 · isMobile · hasTouch）：只收手机宽度下语义成立的子集；
    // 桌面专属断言（侧栏、⌘K 键帽、hover）的 spec 不在其中，Android 壳布局由 mobile-shell / mobile-system 覆盖。
    {
      name: 'mobile',
      testMatch: [
        '**/critical-path.spec.ts',
        '**/a11y.spec.ts',
        '**/ux-empty-recovery.spec.ts',
        '**/mobile-shell.spec.ts',
        '**/mobile-system.spec.ts',
      ],
      use: { ...devices['Pixel 7'] },
    },
  ],
});
