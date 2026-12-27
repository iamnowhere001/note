import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { COPY, searchRecentRemove } from '../apps/web/src/design/copy.ts';
import { waitReady } from './helpers.ts';

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

async function seriousViolations(page: Page) {
  await page.waitForTimeout(340);
  const result = await new AxeBuilder({ page }).analyze();
  return result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
}

async function seedRecent(page: Page) {
  await page.addInitScript(() => {
    if (!localStorage.getItem('note.search.prefs')) {
      localStorage.setItem('note.search.prefs', JSON.stringify({ sort: 'relevance', recent: ['卡片', '东湖', '睡眠'] }));
    }
  });
}

async function openSearch(page: Page) {
  await page.keyboard.press(`${MOD}+k`);
  const input = page.getByRole('combobox', { name: '搜索' });
  await input.waitFor({ state: 'visible' });
  return input;
}

function storedRecent(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('note.search.prefs') ?? '{}').recent as string[]);
}

test.describe('搜索「最近搜索」单条移除（M125-01）', () => {
  test('每条可单独移除，其它词条保留；键盘可达；词条仍可回填；整批清除保留', async ({ page }) => {
    await seedRecent(page);
    await waitReady(page);
    await openSearch(page);
    const dialog = page.getByRole('dialog', { name: COPY.searchTitle });

    // 初始三条最近搜索，词条与移除键成对出现
    await expect(dialog.locator('.search-recent-term')).toHaveText(['卡片', '东湖', '睡眠']);
    await expect(dialog.getByRole('button', { name: searchRecentRemove('东湖') })).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);

    // 鼠标移除「东湖」：只少这一条，其余顺序不变并写入本机偏好
    await dialog.getByRole('button', { name: searchRecentRemove('东湖') }).click();
    await expect(dialog.locator('.search-recent-term')).toHaveText(['卡片', '睡眠']);
    expect(await storedRecent(page)).toEqual(['卡片', '睡眠']);

    // 键盘移除「卡片」：聚焦移除键后回车生效
    const removeCard = dialog.getByRole('button', { name: searchRecentRemove('卡片') });
    await removeCard.focus();
    await expect(removeCard).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog.locator('.search-recent-term')).toHaveText(['睡眠']);
    expect(await storedRecent(page)).toEqual(['睡眠']);

    // 词条本身仍可一键回填搜索框
    await dialog.locator('.search-recent-term').click();
    await expect(page.getByRole('combobox', { name: '搜索' })).toHaveValue('睡眠');

    // 重开页面后只剩「睡眠」；「清除记录」仍能整批清掉
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.noteStore !== undefined, undefined, { timeout: 20_000 });
    await openSearch(page);
    const reopened = page.getByRole('dialog', { name: COPY.searchTitle });
    await expect(reopened.locator('.search-recent-term')).toHaveText(['睡眠']);
    await reopened.getByRole('button', { name: COPY.searchClearRecent }).click();
    await expect(reopened.locator('.search-recent-item')).toHaveCount(0);
    expect(await storedRecent(page)).toEqual([]);
  });
});

test.describe('触屏上的最近搜索移除键（M125-01）', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('移除键命中区 ≥ 44px，浮层不横向溢出，点按只删这一条', async ({ page }) => {
    await seedRecent(page);
    await waitReady(page);
    await openSearch(page);
    const dialog = page.getByRole('dialog', { name: COPY.searchTitle });
    const removeDonghu = dialog.getByRole('button', { name: searchRecentRemove('东湖') });
    await page.waitForTimeout(340); // 等浮层入场动效落定再量命中区
    const box = await removeDonghu.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    const overflow = await dialog.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    await removeDonghu.tap();
    await expect(dialog.locator('.search-recent-term')).toHaveText(['卡片', '睡眠']);
  });
});