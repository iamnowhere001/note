import { expect, test } from '@playwright/test';
import { FIRST_RUN_COPY } from '../apps/web/src/design/firstRunCopy.ts';
import { FIRST_RUN_HINT_KEY } from '../apps/web/src/domain/prefs/firstRunHint.ts';
import { sendNote, waitReady } from './helpers.ts';

const COMPOSER = '[aria-label="笔记内容"][contenteditable]';

test.describe('首启轻引导（M134-01）：直接聚焦输入框 + 一行轻提示', () => {
  test('全新打开：输入框直接获得焦点，提示可见；点「知道了」后隐藏、记住，焦点回到输入框', async ({ page }) => {
    await waitReady(page);
    const hint = page.getByRole('complementary', { name: FIRST_RUN_COPY.hintLabel });
    const composer = page.locator(COMPOSER);
    await expect(hint).toBeVisible();
    await expect(composer).toBeFocused();
    await page.getByRole('button', { name: FIRST_RUN_COPY.dismiss }).click();
    await expect(hint).toHaveCount(0);
    await expect(composer).toBeFocused();
    expect(await page.evaluate((key) => localStorage.getItem(key), FIRST_RUN_HINT_KEY)).toBe('dismissed');
    await page.reload();
    await waitReady(page);
    await expect(page.getByRole('complementary', { name: FIRST_RUN_COPY.hintLabel })).toHaveCount(0);
  });

  test('写下第一条笔记后提示自动收起并记为已关闭（本机记忆）', async ({ page }) => {
    await waitReady(page);
    const hint = page.getByRole('complementary', { name: FIRST_RUN_COPY.hintLabel });
    await expect(hint).toBeVisible();
    await sendNote(page, '第一条笔记');
    await expect(hint).toHaveCount(0);
    expect(await page.evaluate((key) => localStorage.getItem(key), FIRST_RUN_HINT_KEY)).toBe('dismissed');
  });

  test('触屏视口不自动聚焦（不弹键盘），轻提示仍可见可关', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await waitReady(page);
    const hint = page.getByRole('complementary', { name: FIRST_RUN_COPY.hintLabel });
    await expect(hint).toBeVisible();
    await expect(page.locator(COMPOSER)).not.toBeFocused();
    await page.getByRole('button', { name: FIRST_RUN_COPY.dismiss }).click();
    await expect(hint).toHaveCount(0);
    await ctx.close();
  });
});
