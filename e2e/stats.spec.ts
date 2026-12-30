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

    // 热力今天格子可点击，跳到当天筛选
    const todayCell = page.locator('.stats-heat-btn.is-today');
    await expect(todayCell).toHaveCount(1);
    await todayCell.click();
    await expect.poll(() => page.url()).toContain('#/date/');
    await expect(page.locator('.memo-item')).toHaveCount(2);
  });

  test('热力图没有记录的日期不可选中，有记录的日期可筛选', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '热力筛选测试笔记');

    // 侧栏近 12 周热力：只有今天有记录，其余日期不是按钮、不能点选
    const sideEmpty = page.locator('.side-heat .heat-cell.is-empty');
    expect(await sideEmpty.count()).toBeGreaterThan(0);
    await expect(sideEmpty.first()).toHaveAttribute('title', /没有记录$/);
    await expect(sideEmpty.first()).toHaveAttribute('aria-label', /没有记录，不可筛选/);
    await expect(page.locator('.side-heat button.heat-cell')).toHaveCount(1);
    await page.locator('.side-heat button.heat-cell').click();
    await expect.poll(() => page.url()).toContain('#/date/');
    await expect(page.locator('.memo-item')).toHaveCount(1);

    // 统计页年度热力：同样只有有记录的日期可点
    await page.evaluate(() => {
      location.hash = '#/stats';
    });
    await expect(page.locator('.stats-heat-btn')).toHaveCount(1);
    expect(await page.locator('.heat-map [role="img"]').count()).toBeGreaterThan(0);
    await page.locator('.stats-heat-btn').click();
    await expect.poll(() => page.url()).toContain('#/date/');
    await expect(page.locator('.memo-item')).toHaveCount(1);
  });

  test('侧栏总账三数可点进记录统计，热力不再显示冗余小标题', async ({ page }) => {
    await waitReady(page);
    const sidebar = page.locator('.sidebar');
    await expect(sidebar.getByText(COPY.sideHeatTitle, { exact: true })).toHaveCount(0);
    await expect(sidebar.getByText(COPY.sideHeatHint, { exact: true })).toHaveCount(0);
    const statsBtn = sidebar.locator('.side-stats');
    await expect(statsBtn).toContainText(COPY.statCards);
    await expect(statsBtn).toContainText(COPY.tagsTitle);
    await expect(statsBtn).toContainText(COPY.statDays);
    await statsBtn.getByText(COPY.statCards, { exact: true }).click();
    await expect.poll(() => page.url()).toContain('#/stats');
    await expect(page.locator('.page-title')).toHaveText(COPY.navStats);
  });

  test('首屏：今日签写 / 看双面切换，回看提到总账之前，成长台阶默认折叠', async ({ page }) => {
    await waitReady(page);
    await page.evaluate(() => {
      const d = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const now = Date.now();
      localStorage.setItem(
        'note.recall.events',
        JSON.stringify([
          { type: 'review_seen', date, at: now - 2000, noteId: 'old-1' },
          { type: 'review_seen', date, at: now - 1000, noteId: 'old-2' },
        ]),
      );
    });
    await page.reload();
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/stats';
    });
    const tabWrite = page.getByRole('tab', { name: /写/ });
    const tabLook = page.getByRole('tab', { name: /看/ });
    await expect(page.locator('.page-title')).toHaveText(COPY.navStats);
    // 今天没写但有过回看：今日签自动翻到「看」的一面
    await expect(tabLook).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.stats-hero-title')).toHaveText('今天重遇了 2 张旧卡');
    await expect(page.locator('.stats-hero-body')).toHaveText('回头看过，也算数。');
    await expect(page.getByRole('link', { name: '去回顾' })).toHaveAttribute('href', '#/review');
    // 键盘左右键切面并把焦点带到另一面
    await tabLook.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(tabWrite).toBeFocused();
    await expect(tabWrite).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.stats-hero-title')).toHaveText('今天还没有落笔');
    await expect(page.locator('.stats-hero-body')).toHaveText('一句话也算数。此刻写下的，会留给以后的自己。');

    // 写一条后回到统计：写面在前，回看面板位于总账之前，成长台阶默认折叠
    await page.evaluate(() => {
      location.hash = '#/';
    });
    await sendNote(page, '首屏结构测试笔记');
    await page.evaluate(() => {
      location.hash = '#/stats';
    });
    await expect(page.locator('.stats-hero-title')).toHaveText('今天已留下 1 条');
    await expect(page.locator('.stats-ledger')).toBeVisible();
    await expect(page.locator('.stats-recall-panel')).toBeVisible();
    const recallBeforeLedger = await page.evaluate(() => {
      const a = document.querySelector('.stats-recall-panel');
      const b = document.querySelector('.stats-ledger');
      return !!a && !!b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    });
    expect(recallBeforeLedger).toBe(true);
    const growth = page.locator('details.stats-growth');
    await expect(growth).not.toHaveAttribute('open', '');
    await expect(page.locator('.stats-ladder-wrap')).toBeHidden();
    await growth.locator('summary').click();
    await expect(page.locator('.stats-ladder-wrap')).toBeVisible();
    await expect(growth).toHaveAttribute('open', '');
  });
});
