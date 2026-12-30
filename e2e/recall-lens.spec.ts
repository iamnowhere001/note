import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { RECALL_NAV_COPY } from '../apps/web/src/design/recallCopy.ts';
import { sendNote, waitReady } from './helpers.ts';

const lensOf = (page: Page) => page.getByRole('navigation', { name: RECALL_NAV_COPY.lensLabel });
const mainNav = (page: Page) => page.getByRole('navigation', { name: COPY.navMainLabel });

async function goHash(page: Page, hash: string) {
  await page.evaluate((value) => {
    location.hash = value;
  }, hash);
}

async function seriousViolations(page: Page) {
  // 等 view-in 入场动画（120ms）走完，避免把半透明中间帧当成对比度缺陷
  await page.waitForTimeout(340);
  const result = await new AxeBuilder({ page }).analyze();
  return result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
}

test.describe('回看台：五个回看页共用时间镜头条，旧路由与深链全部保留（ADR-0065）', () => {
  test.beforeEach(async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '#读书 回看台测试：记下来只是开始，愿意回头看才算数。');
  });

  test('五条既有深链各自落在对应镜头：只有一枚选中签 aria-current="page"', async ({ page }) => {
    const cases = [
      { hash: '#/review', short: '今日', title: COPY.reviewTitle },
      { hash: '#/weekly', short: '本周', title: COPY.weeklyTitle },
      { hash: '#/random', short: '漫步', title: COPY.randomTitle },
      { hash: '#/map', short: '地图', title: COPY.navCognitiveMap },
      { hash: '#/stats', short: '统计', title: COPY.navStats },
    ];
    for (const item of cases) {
      await goHash(page, item.hash);
      await expect(page.locator('.page-title')).toHaveText(item.title);
      const lens = lensOf(page);
      await expect(lens).toBeVisible();
      await expect(lens.getByRole('link')).toHaveCount(5);
      await expect(lens.locator('[aria-current="page"]')).toHaveCount(1);
      await expect(lens.locator('[aria-current="page"]')).toHaveText(item.short);
      await expect(lens.getByRole('link', { name: item.short, exact: true })).toHaveAttribute('aria-current', 'page');
    }
  });

  test('点纸签互跳五个时间尺度；键盘 Tab / Enter 可达', async ({ page }) => {
    await goHash(page, '#/review');
    await expect(page.locator('.page-title')).toHaveText(COPY.reviewTitle);
    await lensOf(page).getByRole('link', { name: '本周', exact: true }).click();
    await expect(page).toHaveURL(/#\/weekly$/);
    await expect(page.locator('.page-title')).toHaveText(COPY.weeklyTitle);
    await lensOf(page).getByRole('link', { name: '地图', exact: true }).click();
    await expect(page).toHaveURL(/#\/map$/);
    await expect(page.locator('.page-title')).toHaveText(COPY.navCognitiveMap);

    // 键盘：选中签聚焦后 Tab 到下一枚，Enter 跳转
    const today = lensOf(page).getByRole('link', { name: '今日', exact: true });
    await today.focus();
    await page.keyboard.press('Tab');
    await expect(lensOf(page).getByRole('link', { name: '本周', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/weekly$/);
  });

  test('旧深链与带参深链仍落地原页并高亮对应镜头：#/random/map 与 #/weekly/:date', async ({ page }) => {
    await goHash(page, '#/random/map');
    await expect(page).toHaveURL(/#\/random\/map$/);
    await expect(page.locator('.map-layout')).toBeVisible();
    await expect(lensOf(page).locator('[aria-current="page"]')).toHaveText('地图');

    await goHash(page, '#/weekly/2026-12-28');
    await expect(page.locator('.page-title')).toHaveText(COPY.weeklyTitle);
    await expect(lensOf(page).locator('[aria-current="page"]')).toHaveText('本周');
  });

  test('侧栏「回看」只剩「回看台」单入口，五个回看路由都高亮，离开回看页不亮', async ({ page }) => {
    const nav = mainNav(page);
    const recallSection = nav.locator('section.nav-group').nth(1);
    await expect(recallSection.locator('.nav-group-label')).toHaveText(COPY.navGroupRecall);
    await expect(recallSection.locator('.nav-item')).toHaveCount(1);
    await expect(recallSection.locator('.nav-item')).toHaveText(RECALL_NAV_COPY.navHub);

    await goHash(page, '#/');
    await nav.getByRole('button', { name: RECALL_NAV_COPY.navHub, exact: true }).click();
    await expect(page).toHaveURL(/#\/review$/);
    await expect(page.locator('.page-title')).toHaveText(COPY.reviewTitle);
    await expect(nav.locator('.nav-item[aria-current="page"]')).toHaveText(RECALL_NAV_COPY.navHub);

    for (const [hash, title] of [
      ['#/weekly', COPY.weeklyTitle],
      ['#/random', COPY.randomTitle],
      ['#/map', COPY.navCognitiveMap],
      ['#/stats', COPY.navStats],
    ] as const) {
      await goHash(page, hash);
      await expect(page.locator('.page-title')).toHaveText(title);
      await expect(nav.locator('.nav-item[aria-current="page"]')).toHaveCount(1);
      await expect(nav.locator('.nav-item[aria-current="page"]')).toHaveText(RECALL_NAV_COPY.navHub);
    }

    await goHash(page, '#/docs');
    await expect(nav.locator('.nav-item[aria-current="page"]')).not.toContainText(RECALL_NAV_COPY.navHub);
    await expect(page.locator('.recall-lens')).toHaveCount(0);
  });

  test('非回看页（全部笔记）不渲染镜头条；每日回顾页无 serious / critical 无障碍违规', async ({ page }) => {
    await expect(page.locator('.recall-lens')).toHaveCount(0);
    await goHash(page, '#/review');
    await expect(lensOf(page)).toBeVisible();
    await expect(page.locator('.page-title')).toHaveText(COPY.reviewTitle);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});
