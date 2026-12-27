import { expect, test } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { formatWeekLabel } from '../apps/web/src/domain/review/weekly.ts';
import { dateKey } from '../apps/web/src/domain/notes/view.ts';
import { makeNote, sendNote, waitReady } from './helpers.ts';

function localDay(offsetFromMonday: number): Date {
  const today = new Date();
  const mondayOffset = (today.getDay() + 6) % 7;
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - mondayOffset + offsetFromMonday, 10, 0, 0);
  return d;
}

function mondayKey(weekOffset: number): string {
  const d = localDay(weekOffset * 7);
  return dateKey(d.getTime());
}

/** 直接写入本地库（只用于造过去周的笔记；写完后重新加载页面让应用读到） */
async function seedPast(page: import('@playwright/test').Page, notes: Array<Record<string, unknown>>) {
  await page.evaluate((list) => {
    const store = (window as unknown as { __noteTest?: { store: { putNote: (n: unknown) => void } } }).__noteTest?.store;
    for (const n of list) store?.putNote(n);
  }, notes);
  await page.goto('/');
  await page.locator('[aria-label="笔记内容"][contenteditable]').waitFor({ state: 'visible', timeout: 20_000 });
  await page.waitForFunction(() => document.documentElement.dataset.noteStore !== undefined, undefined, { timeout: 20_000 });
}

test.describe('每周回顾（M22-01 跨周回看）', () => {
  test('翻周、选周面板、重读/全部切换与热力日期跳转', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '#生活 本周的一条笔记，用来验证本周回顾。');

    const prevMonday = localDay(-7);
    const prevMonKey = dateKey(prevMonday.getTime());
    const prevMon = prevMonday.getTime();
    const prevTue = prevMon + 26 * 3600_000;
    const olderKey = mondayKey(-3);
    const olderTs = localDay(-21).getTime();
    const seed = [
      makeNote('11111111-1111-4111-8111-000000000001', '#读书 上周一第一条：读了一本书。', prevMon),
      makeNote('11111111-1111-4111-8111-000000000002', '#读书 上周一第二条：又读了一章。', prevMon + 60_000),
      makeNote('11111111-1111-4111-8111-000000000003', '#工作 上周一第三条：复盘了项目。', prevMon + 120_000),
      makeNote('11111111-1111-4111-8111-000000000004', '#产品 上周二第一条：想到一个点子。', prevTue),
      makeNote('11111111-1111-4111-8111-000000000005', '#生活 上周二第二条：傍晚散了步。', prevTue + 60_000),
      makeNote('11111111-1111-4111-8111-000000000006', '#读书 三周前的一条记录。', olderTs),
    ];
    await seedPast(page, seed);

    await page.evaluate(() => {
      location.hash = '#/weekly';
    });
    await expect(page.locator('.page-title')).toHaveText(COPY.weeklyTitle);
    // 默认是本周：4 条统计卡、下一周禁用、上一周可用
    await expect(page.locator('.weekly-stat-card')).toHaveCount(4);
    await expect(page.locator('.weekly-stat-card').first()).toContainText(COPY.weeklyStatNotes);
    await expect(page.locator('.weekly-stat-card').filter({ hasText: COPY.weeklyStatChars })).toBeVisible();
    await expect(page.getByRole('button', { name: COPY.weeklyNext })).toBeDisabled();
    await expect(page.getByRole('button', { name: COPY.weeklyPrev })).toBeEnabled();

    // 选择周面板：列出本周、上周与三周前（跳过无记录的两周前），并显示条数
    await page.getByRole('button', { name: /选择周/ }).click();
    const menu = page.getByRole('menu', { name: COPY.weeklyPicker });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitemradio')).toHaveCount(3);
    await expect(menu.getByRole('menuitemradio').nth(0)).toContainText('本周 · 1 条');
    await expect(menu.getByRole('menuitemradio').nth(1)).toContainText('上周 · 5 条');
    await expect(menu.getByRole('menuitemradio').nth(2)).toContainText('3 周前 · 1 条');
    // ↑↓ 在面板内移动焦点，Esc 关闭并把焦点还给触发按钮
    await expect(menu.getByRole('menuitemradio').nth(0)).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitemradio').nth(1)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(page.getByRole('button', { name: /选择周/ })).toBeFocused();

    // 选择上周：URL 深链、副标题相对标签、统计口径切到过去周
    await page.getByRole('button', { name: /选择周/ }).click();
    await page.getByRole('menuitemradio').filter({ hasText: '上周 · 5 条' }).click();
    await expect.poll(() => page.url()).toContain(`#/weekly/${prevMonKey}`);
    await expect(page.locator('.page-sub')).toContainText(formatWeekLabel(prevMon));
    await expect(page.locator('.page-sub')).toContainText('上周');
    await expect(page.locator('.weekly-stat-card').first()).toContainText(COPY.weeklyStatNotesPast);
    await expect(page.locator('.weekly-stat-card').filter({ hasText: COPY.weeklyStatChars })).toContainText(COPY.unitChars);
    await expect(page.locator('.weekly-stat-card').filter({ hasText: COPY.weeklyStatTags })).toContainText('4');
    await expect(page.getByRole('button', { name: COPY.weeklyBackCurrent })).toBeVisible();

    // 重读三条 / 全部 5 条切换
    await expect(page.locator('.weekly-tabs .seg-btn')).toHaveCount(2);
    await expect(page.locator('.memo-item')).toHaveCount(3);
    await page.getByRole('button', { name: '全部 5 条' }).click();
    await expect(page.locator('.memo-item')).toHaveCount(5);
    await expect(page.getByRole('button', { name: COPY.weeklyPicksTitle })).toHaveAttribute('aria-pressed', 'false');

    // 热力日格可点击：跳到当天时间线筛选（上周一共 3 条）
    const dayBtn = page.getByRole('button', { name: new RegExp(`${prevMonKey} 周一，点击查看当天笔记`) });
    await dayBtn.click();
    await expect.poll(() => page.url()).toContain(`#/date/${prevMonKey}`);
    await expect(page.locator('.memo-item')).toHaveCount(3);

    // 深链进入该周任意一天都归一化到周一
    const prevThu = dateKey(localDay(-4).getTime());
    await page.evaluate((key) => {
      location.hash = `#/weekly/${key}`;
    }, prevThu);
    await expect(page.locator('.page-sub')).toContainText(formatWeekLabel(prevMon));
    await expect(page.locator('.weekly-stat-card').first()).toContainText(COPY.weeklyStatNotesPast);

    // 空周：两周前没有笔记，给出空态与「看上一个有记录的周」跳转（三周前）
    await page.getByRole('button', { name: COPY.weeklyPrev }).click();
    const emptyKey = mondayKey(-2);
    await expect.poll(() => page.url()).toContain(`#/weekly/${emptyKey}`);
    await expect(page.locator('.weekly-empty .empty-state')).toHaveText(COPY.weeklyWeekEmpty);
    // 过往空周只给有记录的周跳转，不出现「去写一条」（现在写也填不进那一周）
    await expect(page.locator('.weekly-empty-actions').getByRole('button', { name: COPY.emptyWriteAction })).toHaveCount(0);
    await page.getByRole('button', { name: COPY.weeklyEmptyPrev }).click();
    await expect.poll(() => page.url()).toContain(`#/weekly/${olderKey}`);
    await expect(page.locator('.weekly-stat-card').first()).toContainText('1');

    // 回到本周
    await page.getByRole('button', { name: COPY.weeklyBackCurrent }).click();
    await expect.poll(() => page.url()).toMatch(/#\/weekly$/);
    await expect(page.locator('.weekly-stat-card').first()).toContainText(COPY.weeklyStatNotes);
  });

  test('没有任何笔记时展示安静空态与「去写一条」出口，周导航不可翻', async ({ page }) => {
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/weekly';
    });
    await expect(page.locator('.page-title')).toHaveText(COPY.weeklyTitle);
    await expect(page.locator('.weekly-empty .empty-state')).toHaveText(COPY.weeklyEmpty);
    await expect(page.getByRole('button', { name: COPY.weeklyPrev })).toBeDisabled();
    await expect(page.getByRole('button', { name: COPY.weeklyNext })).toBeDisabled();
    const actions = page.locator('.weekly-empty-actions');
    await expect(actions.getByRole('button')).toHaveCount(1);
    await actions.getByRole('button', { name: COPY.emptyWriteAction }).click();
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.locator('[aria-label="笔记内容"][contenteditable]')).toBeVisible();
  });
});