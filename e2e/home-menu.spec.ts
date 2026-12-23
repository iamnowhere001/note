import { expect, test } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { sendNote, waitReady } from './helpers.ts';

test.describe('全部笔记顶栏：透明吸顶 + 页题下拉菜单', () => {
  test('顶栏本身不铺底色；滚动后页题与搜索框下的卡片被渐变遮罩盖住', async ({ page }) => {
    await waitReady(page);
    for (let i = 0; i < 8; i++) await sendNote(page, `透明顶栏测试第 ${i + 1} 条：${'内容'.repeat(20)}`);
    const header = page.locator('header');
    expect(await header.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    expect(await header.evaluate((el) => getComputedStyle(el, '::before').opacity)).toBe('0');
    expect(await header.evaluate((el) => getComputedStyle(el).borderBottomWidth)).toBe('0px');
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(header).toHaveClass(/is-scrolled/);
    await expect.poll(() => header.evaluate((el) => getComputedStyle(el, '::before').opacity)).toBe('1');
    expect((await header.boundingBox())!.y).toBe(0);
    await expect(page.locator('header .search-trigger')).toBeInViewport();
    await expect(page.locator('.top-heading')).toBeInViewport();
  });

  test('页题下拉框：排序方式切换后生效并本地记忆', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '最早一条');
    await page.waitForTimeout(40);
    await sendNote(page, '最新一条');
    await expect(page.locator('.top-heading')).toContainText(COPY.navAll);
    await page.getByRole('button', { name: COPY.homePageMenu }).click();
    await expect(page.getByRole('menu', { name: COPY.homePageMenu })).toBeVisible();
    await page.getByRole('menuitem', { name: COPY.tagPageSort }).click();
    await page.getByRole('menuitemradio', { name: COPY.tagSortCreatedAsc }).click();
    await expect(page.locator('.memo-item').first()).toContainText('最早一条');
    await page.reload();
    await page.locator('.memo-item').first().waitFor();
    await expect(page.locator('.memo-item').first()).toContainText('最早一条');
  });

  test('多选笔记：勾选、全选、完成退出；导出整库 Markdown', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '#测试 待多选的第一条');
    await sendNote(page, '#测试 待多选的第二条');
    await page.getByRole('button', { name: COPY.homePageMenu }).click();
    await page.getByRole('menuitem', { name: COPY.tagPageMultiSelect }).click();
    await expect(page.locator('.composer')).toHaveCount(0);
    await expect(page.locator('.tag-select-head')).toContainText('已选择了 0 条笔记');
    await page.locator('.memo-item').first().click();
    await expect(page.locator('.tag-select-head')).toContainText('已选择了 1 条笔记');
    await page.locator('.tag-select-link').click();
    await expect(page.locator('.tag-select-head')).toContainText('已选择了 2 条笔记');
    await expect(page.locator('.tag-select-bar')).toContainText(COPY.tagSelectCopy);
    await page.locator('.tag-select-done').click();
    await expect(page.locator('.composer')).toBeVisible();
    await page.getByRole('button', { name: COPY.homePageMenu }).click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: COPY.tagPageExport }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^note-全部笔记-\d{4}-\d{2}-\d{2}\.md$/);
  });
});