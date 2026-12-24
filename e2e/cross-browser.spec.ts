import { expect, test } from '@playwright/test';
import { sendNote, waitReady } from './helpers.ts';

test.describe('跨浏览器 OPFS 持久化', () => {
  test('本地库（OPFS 优先，不支持时明确回退）：写入笔记 → 刷新后仍在', async ({ page }) => {
    await waitReady(page);
    // 主路径应为 sqlite OPFS；不支持 sahpool 的浏览器（如 Playwright WebKit）必须落到明确的 localStorage 回退并给出提示
    const kind = await page.evaluate(() => document.documentElement.dataset.noteStore);
    expect(['sqlite', 'localStorage']).toContain(kind);
    if (kind === 'localStorage') {
      await expect(page.getByText('当前浏览器不支持离线本地库')).toBeVisible();
    }
    const marker = `跨浏览器持久化验证 ${test.info().project.name} ${Date.now()}`;
    await sendNote(page, marker);
    await expect(page.locator('.memo-item').first()).toContainText(marker);
    await page.waitForTimeout(400);
    await page.reload();
    await page.locator('[aria-label="笔记内容"][contenteditable]').waitFor({ state: 'visible', timeout: 20_000 });
    await page.waitForFunction(() => document.documentElement.dataset.noteStore !== undefined, undefined, { timeout: 20_000 });
    expect(await page.evaluate(() => document.documentElement.dataset.noteStore)).toBe(kind);
    await expect(page.locator('.memo-item').first()).toContainText(marker);
  });

  test('配额不足提示（模拟 worker storageFull）：横幅展示且导出可用', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '配额不足前写入的笔记');
    // 通过主线程 store 的订阅通道模拟 worker 上报 storageFull（sqlite-worker 的 onStorageEvent 通道）
    await page.evaluate(() => {
      const store = window.__noteTest!.store as unknown as {
        setFull?: (f: boolean) => void;
        subscribeStorage?: unknown;
      };
      // MirrorNoteStore.setFull 是 protected（仅 TS 可见），运行时可直接调用，覆盖同一订阅路径
      if (typeof store.setFull === 'function') store.setFull(true);
    });
    const banner = page.getByRole('alert').filter({ hasText: '本地存储空间不足' });
    await expect(banner.first()).toBeVisible();
    // 已写入笔记仍可读，导出按钮仍在横幅上可用
    await expect(page.locator('.memo-item').first()).toContainText('配额不足前写入的笔记');
    await expect(banner.first().getByRole('button', { name: /导出/ })).toBeVisible();
  });
});