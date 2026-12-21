import { expect, test } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { sendNote, waitReady } from './helpers.ts';

test.describe('统计模块（M21-01）', () => {
  test('无记录时展示安静空态，不渲染空图表', async ({ page }) => {
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/stats';
    });
    await expect(page.locator('.page-title')).toHaveText(COPY.navStats);
    await expect(page.locator('.stat-card')).toHaveCount(6);
    await expect(page.locator('.empty-state')).toHaveText(COPY.statsEmpty);
    await expect(page.locator('.stats-days')).toHaveCount(0);
  });

  test('概览维度、指标切换、月份边界与热力日期筛选', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '#读书 统计测试第一条：读了一本书。');
    await sendNote(page, '#生活 统计测试第二条：晚饭后散步。');
    await page.evaluate(() => {
      location.hash = '#/stats';
    });
    await expect(page.locator('.page-title')).toHaveText(COPY.navStats);
    await expect(page.locator('.stat-card')).toHaveCount(6);
    await expect(page.locator('.stat-card').filter({ hasText: COPY.statsStreak })).toBeVisible();
    await expect(page.locator('.stat-card').getByText(COPY.statsMaxDay, { exact: true })).toBeVisible();
    await expect(page.locator('.stat-card').getByText(COPY.statsAvg, { exact: true })).toBeVisible();

    // 月度记录：5 项指标 + 整月日柱；只有本月数据，上个月/上一年不可点
    await expect(page.locator('.stats-month-metrics .stats-metric')).toHaveCount(5);
    expect(await page.locator('.stats-days .stats-day').count()).toBeGreaterThanOrEqual(28);
    await expect(page.getByRole('button', { name: COPY.statsPrevMonth })).toBeDisabled();
    await expect(page.getByRole('button', { name: COPY.statsYearPrev })).toBeDisabled();

    // 条数 / 字数切换
    const charsBtn = page.getByRole('button', { name: COPY.statsMetricChars });
    await charsBtn.click();
    await expect(charsBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: COPY.statsMetricCount })).toHaveAttribute('aria-pressed', 'false');

    // 记录节律与字数分布
    await expect(page.locator('.stats-hour-chart .stats-hour-col')).toHaveCount(24);
    await expect(page.locator('.stats-week-grid .stats-week-col')).toHaveCount(7);
    await expect(page.locator('.stats-length-row')).toHaveCount(5);

    // 热力今天格子可点按，跳到当天筛选
    const todayCell = page.locator('.stats-heat-btn.is-today');
    await expect(todayCell).toHaveCount(1);
    await todayCell.click();
    await expect.poll(() => page.url()).toContain('#/date/');
    await expect(page.locator('.memo-item')).toHaveCount(2);
  });
});