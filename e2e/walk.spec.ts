import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { sendNote, trackErrors, waitReady } from './helpers.ts';

async function seriousViolations(page: Page) {
  // 等 view-in 入场动画（220ms）走完，避免把半透明中间帧当成对比度缺陷
  await page.waitForTimeout(340);
  const result = await new AxeBuilder({ page }).analyze();
  return result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
}

const RAIL_ITEMS = '.walk-trail-rail .walk-trail-item';

async function openRandom(page: Page): Promise<void> {
  await page.evaluate(() => {
    sessionStorage.removeItem('note.walk.session');
    location.hash = '#/';
  });
  await page.waitForTimeout(160);
  await page.getByRole('button', { name: COPY.navRandom, exact: true }).click();
  await expect(page).toHaveURL(/#\/random$/);
  await expect(page.locator('.walk-cover')).toBeVisible();
}

test.describe('随机漫步：循迹 / 随缘双步法（M41-01）', () => {
  test('封面步法、循迹走动、候选与相关度、回退后不走回头路、死路、收步小结与再走一程', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '#读书 卡片笔记写作法：记下来只是开始，愿意回头看才算数，重读旧笔记时才发现很多想法早就写过。');
    await sendNote(page, '#读书 重读《卡片笔记写作法》：旧笔记愿意回头看才算数，记下来只是开始。');
    await sendNote(page, '#产品 随机漫步应该沿着内容线索走，每一步都说明两篇文字为什么相近，以及相关度是多少。');
    await sendNote(page, '#产品 随机漫步的线索来自共享标签与共同短语；循迹时按相关度走向下一站，随缘时纯随机。');
    await sendNote(page, '#孤岛 荒岛求生清单：淡水、火种与一把小刀。');

    await openRandom(page);
    // 封面：步法选择（默认循迹）、可漫步事实、开始与回到时间线
    await expect(page.locator('.walk-cover-title')).toHaveText(COPY.walkCoverTitle);
    await expect(page.locator('.walk-cover-facts')).toContainText('可漫步 5 条');
    const traceMode = page.locator('.walk-mode', { hasText: COPY.walkModeTrace });
    const driftMode = page.locator('.walk-mode', { hasText: COPY.walkModeDrift });
    await expect(traceMode).toHaveAttribute('aria-pressed', 'true');
    await expect(driftMode).toHaveAttribute('aria-pressed', 'false');
    expect(await seriousViolations(page)).toEqual([]);

    // 开始漫步：循迹起点一定是有相关笔记可走的那一条
    await page.getByRole('button', { name: COPY.walkCoverStart }).click();
    await expect(page.locator('.walk-stage')).toBeVisible();
    await expect(page.locator(RAIL_ITEMS)).toHaveCount(1);
    await expect(page.locator('.walk-clue')).toContainText(COPY.walkClueStart);
    await expect(page.locator('.walk-page .page-sub')).toContainText('第 1 步 · ' + COPY.walkModeTrace);
    const candidates = page.locator('.walk-candidate');
    expect(await candidates.count()).toBeGreaterThanOrEqual(1);
    const firstSnip = (await page.locator('.walk-candidate-snippet').first().innerText()).trim();

    // → 下一条：走向第一候选，线索条说明为什么走到这里，并显示相关度百分比
    await page.keyboard.press('ArrowRight');
    await expect(page.locator(RAIL_ITEMS)).toHaveCount(2);
    await expect(page.locator('.walk-stage .memo-item')).toContainText(firstSnip.slice(0, 12));
    const clue = page.locator('.walk-clue');
    await expect(clue).toContainText('循迹 · 从上一条走到这里');
    await expect(clue).toContainText('相关度');
    await expect(clue).toContainText('%');
    await expect(page.locator('.walk-trail-link').first()).toContainText('%');
    await expect(page.locator('.walk-muse')).toContainText(COPY.walkMuseLocal);
    expect(await seriousViolations(page)).toEqual([]);

    // ← 退回上一步：足迹回到 1 步；已走过的边不再走（起点随机，可能还有其它弱候选，逐条走完直到线索走到头）
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator(RAIL_ITEMS)).toHaveCount(1);
    for (let i = 0; i < 6; i += 1) {
      if (await page.locator('.walk-deadend').count()) break;
      await page.keyboard.press('ArrowRight');
      await expect(page.locator(RAIL_ITEMS)).toHaveCount(2);
      await page.keyboard.press('ArrowLeft');
      await expect(page.locator(RAIL_ITEMS)).toHaveCount(1);
    }
    await expect(page.locator('.walk-deadend')).toContainText(COPY.walkDeadEnd);
    await expect(page.getByRole('button', { name: COPY.randomNext })).toHaveCount(0);

    // 死路里随缘再走一条：线索条变为随缘
    await page.getByRole('button', { name: COPY.walkDriftOne }).click();
    await expect(page.locator(RAIL_ITEMS)).toHaveCount(2);
    await expect(page.locator('.walk-clue')).toContainText('随缘 ·');

    // 途中切到随缘步法仍可继续
    const driftSeg = page.locator('.walk-mode-seg .seg-btn', { hasText: COPY.walkModeDrift });
    await driftSeg.click();
    await expect(driftSeg).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: COPY.randomNext }).click();
    await expect(page.locator(RAIL_ITEMS)).toHaveCount(3);
    await expect(page.locator('.walk-clue')).toContainText('随缘 ·');

    // 收步小结：步数、最远天数、途经标签、走过笔记，可再走一程
    await page.getByRole('button', { name: COPY.walkFinish }).click();
    await expect(page.locator('.walk-summary-title')).toHaveText(COPY.walkSummaryTitle);
    await expect(page.locator('.walk-figure-value').first()).toContainText('3');
    await expect(page.locator('.walk-summary-list .walk-summary-item')).toHaveCount(3);
    expect(await page.locator('.walk-tag-chip').count()).toBeGreaterThanOrEqual(1);
    expect(await seriousViolations(page)).toEqual([]);

    await page.getByRole('button', { name: COPY.walkAgain }).click();
    await expect(page.locator('.walk-cover')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('范围筛选：单条笔记的标签范围给出单卡死路；刷新后按会话续走；随缘步法照常翻牌', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '#漫步测试 重复的力量：每天写一点，隔一个月回看才知道走了多远。');
    await sendNote(page, '#漫步测试 每天写一点再回看，重复的力量在旧笔记里看得见。');
    await sendNote(page, '#孤岛 荒岛求生清单：淡水、火种与一把小刀。');

    await openRandom(page);
    const scope = page.getByLabel(COPY.randomScopeLabel);
    await scope.selectOption({ label: '#孤岛' });
    await expect(page.locator('.walk-cover-facts')).toContainText('可漫步 1 条');
    await page.getByRole('button', { name: COPY.walkCoverStart }).click();
    await expect(page.locator('.walk-deadend')).toContainText(COPY.walkDeadEndSingle);
    await expect(page.getByRole('button', { name: COPY.randomNext })).toHaveCount(0);

    // 换回全部：足迹清空回到封面
    await scope.selectOption('');
    await expect(page.locator('.walk-cover')).toBeVisible();
    await expect(page.locator('.walk-cover-facts')).toContainText('可漫步 3 条');

    // 循迹走两步后刷新：sessionStorage 里的会话让漫步原地续上
    await page.getByRole('button', { name: COPY.walkCoverStart }).click();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator(RAIL_ITEMS)).toHaveCount(2);
    const stageText = (await page.locator('.walk-stage .memo-item').innerText()).trim();
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.noteStore !== undefined, undefined, { timeout: 20_000 });
    await expect(page.locator('.walk-stage .memo-item')).toContainText(stageText.slice(0, 10));
    await expect(page.locator(RAIL_ITEMS)).toHaveCount(2);
    await expect(page.locator('.walk-page .page-sub')).toContainText('第 2 步');

    // 切到随缘继续翻：仍写最近 20 条
    await page.locator('.walk-mode-seg .seg-btn', { hasText: COPY.walkModeDrift }).click();
    await page.getByRole('button', { name: COPY.randomNext }).click();
    await expect(page.locator(RAIL_ITEMS)).toHaveCount(3);
    expect(await page.evaluate(() => sessionStorage.getItem('note.walk.session') ?? '')).toContain('"via":"drift"');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('note.random.recent') ?? '[]').length)).toBeGreaterThanOrEqual(3);
    expect(errors).toEqual([]);
  });

  test('设置 › 智能的漫步向导开关即时控制沿途一问；默认开启并标注本机提示', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '#读书 卡片笔记写作法：记下来只是开始，愿意回头看才算数，重读旧笔记时才发现很多想法早就写过。');
    await sendNote(page, '#读书 重读《卡片笔记写作法》：旧笔记愿意回头看才算数，记下来只是开始。');

    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    const dialog = page.getByRole('dialog', { name: '设置' });
    await dialog.locator('.settings-rail').getByRole('button', { name: '智能' }).click();
    const guideSwitch = dialog.getByRole('switch', { name: COPY.walkGuideSettingTitle });
    await expect(guideSwitch).toHaveAttribute('aria-checked', 'true');
    await expect(dialog.locator('.walk-guide-state')).toHaveText(COPY.smartStateOn);

    await page.keyboard.press('Escape');
    await openRandom(page);
    await page.getByRole('button', { name: COPY.walkCoverStart }).click();
    await expect(page.locator('.walk-muse')).toBeVisible();
    await expect(page.locator('.walk-muse-badge')).toHaveText(COPY.walkMuseLocal);
    const firstLine = await page.locator('.walk-muse-text').innerText();
    const nextLine = page.locator('.walk-muse-next');
    if ((await nextLine.count()) > 0) {
      await nextLine.click();
      expect(await page.locator('.walk-muse-text').innerText()).not.toBe(firstLine);
    }

    // 关掉向导：回到漫步页，沿途一问消失，偏好写进本机
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    await dialog.locator('.settings-rail').getByRole('button', { name: '智能' }).click();
    await guideSwitch.click();
    await expect(guideSwitch).toHaveAttribute('aria-checked', 'false');
    expect(await page.evaluate(() => localStorage.getItem('note.smart.walkGuide'))).toBe('off');
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      location.hash = '#/random';
    });
    await expect(page.locator('.walk-stage')).toBeVisible();
    await expect(page.locator('.walk-muse')).toHaveCount(0);

    // 重新打开恢复
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    await dialog.locator('.settings-rail').getByRole('button', { name: '智能' }).click();
    await guideSwitch.click();
    await expect(guideSwitch).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      location.hash = '#/random';
    });
    await expect(page.locator('.walk-muse')).toBeVisible();
    expect(errors).toEqual([]);
  });
});