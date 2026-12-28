import { expect, test } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';

test.describe('全局渲染错误兜底（体检 P1）', () => {
  test('组件渲染抛错时显示恢复说明与刷新按钮，而不是白屏', async ({ page }) => {
    // 注入可预测的渲染异常：首页输入台依赖的精细指针媒体查询抛错，由 ErrorBoundary 接住
    await page.addInitScript(() => {
      const orig = window.matchMedia.bind(window);
      window.matchMedia = (query: string) => {
        if (query.includes('hover: hover')) throw new Error('e2e intentional render crash');
        return orig(query);
      };
    });
    await page.goto('/');
    const alert = page.getByRole('alert');
    await expect(alert).toContainText(COPY.appCrashTitle);
    await expect(alert).toContainText(COPY.appCrashDesc);
    await expect(alert.getByRole('button', { name: COPY.appCrashReload })).toBeVisible();
  });
});
