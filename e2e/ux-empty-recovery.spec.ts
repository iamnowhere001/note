import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { COPY, searchRecoverWrite } from '../apps/web/src/design/copy.ts';
import { makeNote, sendNote, waitReady } from './helpers.ts';

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

async function seriousViolations(page: Page) {
  await page.waitForTimeout(340);
  const result = await new AxeBuilder({ page }).analyze();
  return result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
}

async function openSearch(page: Page, text: string) {
  await page.keyboard.press(`${MOD}+k`);
  const input = page.getByRole('combobox', { name: '搜索' });
  await input.waitFor({ state: 'visible' });
  await input.fill(text);
}

async function seedOld(page: Page, id: string, content: string, daysAgo: number) {
  const note = makeNote(id, content, Date.now() - daysAgo * 24 * 3600_000);
  await page.evaluate((n) => {
    const store = (window as unknown as { __noteTest?: { store: { putNote: (x: unknown) => void } } }).__noteTest?.store;
    store?.putNote(n);
  }, note);
}

test.describe('空态出口与搜索零结果恢复（M123-01）', () => {
  test('搜索零结果：去掉筛选只留关键词重搜；用关键词写一张预填输入台；仅筛选时只给清空', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '#读书 卡片笔记写作法：记下来只是开始，愿意回头看才算数。');

    // 关键词 + 筛选条件（has:image 但没有图片）→ 零结果
    await openSearch(page, '卡片 has:image');
    const dialog = page.getByRole('dialog', { name: COPY.searchTitle });
    await expect(dialog.locator('.search-empty')).toBeVisible();
    await expect(dialog.locator('.search-empty-title')).toHaveText(COPY.searchEmpty);
    await expect(dialog).toContainText(COPY.searchEmptyHint);
    await expect(dialog.getByRole('button', { name: COPY.searchRecoverRelax })).toBeVisible();
    await expect(dialog.getByRole('button', { name: searchRecoverWrite('卡片') })).toBeVisible();
    await expect(dialog.getByRole('button', { name: COPY.searchRecoverClear })).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);

    // 去掉筛选条件 → 查询只剩关键词并重新命中
    await dialog.getByRole('button', { name: COPY.searchRecoverRelax }).click();
    await expect(page.getByRole('combobox', { name: '搜索' })).toHaveValue('卡片');
    await expect(dialog.locator('.result-item')).toHaveCount(1);
    await expect(dialog.locator('.result-item')).toContainText('卡片笔记写作法');

    // 用「关键词」写一张：关浮层、回首页、输入台已预填且不含语法片段
    await page.getByRole('combobox', { name: '搜索' }).fill('完全不存在的关键词 has:image');
    await dialog.getByRole('button', { name: searchRecoverWrite('完全不存在的关键词') }).click();
    await expect(page.getByRole('dialog', { name: COPY.searchTitle })).toHaveCount(0);
    // 首页可以不带宽 hash：只断言落在首页（空 hash 或 #/）
    await expect.poll(() => new URL(page.url()).hash).toMatch(/^(#\/)?$/);
    const composer = page.locator('[aria-label="笔记内容"][contenteditable]');
    await expect(composer).toContainText('完全不存在的关键词');
    await expect(composer).not.toContainText('has:image');

    // 只有筛选条件：没有关键词可留也没有可写的，只剩清空
    await openSearch(page, 'is:pinned');
    const onlyFilter = page.getByRole('dialog', { name: COPY.searchTitle });
    await expect(onlyFilter.locator('.search-empty')).toBeVisible();
    await expect(onlyFilter.getByRole('button', { name: COPY.searchRecoverRelax })).toHaveCount(0);
    await expect(onlyFilter.getByRole('button', { name: /写一张/ })).toHaveCount(0);
    await onlyFilter.getByRole('button', { name: COPY.searchRecoverClear }).click();
    await expect(page.getByRole('combobox', { name: '搜索' })).toHaveValue('');
    await expect(onlyFilter.locator('.search-hint')).toBeVisible();

    // 纯文字零结果：不给「去掉筛选条件」，仍可写一张
    await page.getByRole('combobox', { name: '搜索' }).fill('完全不存在xyz');
    await expect(onlyFilter.locator('.search-empty')).toBeVisible();
    await expect(onlyFilter.getByRole('button', { name: COPY.searchRecoverRelax })).toHaveCount(0);
    await expect(onlyFilter.getByRole('button', { name: searchRecoverWrite('完全不存在xyz') })).toBeVisible();
  });

  test('每日回顾空态：无笔记去写一条；标签范围筛空可看全部并立即出卡；只有新笔记时不催', async ({ page }) => {
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/review';
    });
    await expect(page.getByRole('heading', { name: COPY.reviewTitle })).toBeVisible();
    const empty = page.locator('.paper-empty');
    await expect(empty.locator('.empty-state')).toHaveText(COPY.reviewEmptyNoNotes);
    await expect(empty.locator('.paper-empty-actions .btn')).toHaveCount(1);
    await expect(empty.getByRole('button', { name: COPY.emptyWriteAction })).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
    await empty.getByRole('button', { name: COPY.emptyWriteAction }).click();
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.locator('[aria-label="笔记内容"][contenteditable]')).toBeVisible();

    // 只有新笔记（还没到可回顾的年龄）：给出等待提示，不出现行动按钮
    await sendNote(page, '#读书 刚写下的一条，还不够旧。');
    await page.evaluate(() => {
      location.hash = '#/review';
    });
    await expect(page.locator('.paper-empty .empty-state')).toHaveText(COPY.reviewEmpty);
    await expect(page.locator('.paper-empty .paper-empty-actions')).toHaveCount(0);

    // 库里有旧笔记、但范围标签下没有：可「看全部笔记」清掉范围后立即出卡
    await seedOld(page, '33333333-3333-4333-8333-000000000001', '#读书 两周前的一条旧笔记。', 15);
    await page.evaluate(() => {
      localStorage.setItem('note.review.prefs', JSON.stringify({ scopeTag: '工作' }));
    });
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/review';
    });
    const scoped = page.locator('.paper-empty');
    await expect(scoped.locator('.empty-state')).toHaveText(COPY.reviewEmptyScope);
    await expect(scoped.getByRole('button', { name: COPY.emptyWriteAction })).toBeVisible();
    await scoped.getByRole('button', { name: COPY.reviewEmptyAll }).click();
    await expect(page.locator('.review-stage .review-card')).toContainText('两周前的一条旧笔记');
    await expect(page.locator('.paper-empty')).toHaveCount(0);
  });

  test('随机漫步空态：无笔记去写一条；范围标签筛空可看全部回到封面', async ({ page }) => {
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/random';
    });
    await expect(page.getByRole('heading', { name: COPY.randomTitle })).toBeVisible();
    const empty = page.locator('.paper-empty');
    await expect(empty.locator('.empty-state')).toHaveText(COPY.randomEmpty);
    await expect(empty.getByRole('button', { name: COPY.emptyWriteAction })).toBeVisible();
    await expect(empty.getByRole('button', { name: COPY.randomEmptyAll })).toHaveCount(0);
    await empty.getByRole('button', { name: COPY.emptyWriteAction }).click();
    await expect(page).toHaveURL(/#\/$/);

    // 已保存范围标签下没有笔记：可「看全部」清掉范围并回到封面
    await page.waitForTimeout(200);
    await seedOld(page, '44444444-4444-4444-8444-000000000001', '#读书 只在读书标签下的一条。', 1);
    await waitReady(page);
    await expect(page.locator('.memo-item')).toHaveCount(1);
    await page.evaluate(() => {
      sessionStorage.setItem('note.walk.session', JSON.stringify({ mode: 'trace', scopeTag: '工作', trail: [], usedEdges: [] }));
    });
    await page.goto('/#/random');
    await page.waitForFunction(() => document.documentElement.dataset.noteStore !== undefined, undefined, { timeout: 20_000 });
    const scoped = page.locator('.paper-empty');
    await expect(scoped.locator('.empty-state')).toHaveText(COPY.walkEmptyScope);
    await expect(scoped.getByRole('button', { name: COPY.emptyWriteAction })).toBeVisible();
    await scoped.getByRole('button', { name: COPY.randomEmptyAll }).click();
    await expect(page.locator('.walk-cover')).toBeVisible();
    await expect(page.locator('.paper-empty')).toHaveCount(0);
  });
});

test.describe('触屏上的空态与搜索关闭（M123-01）', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('搜索关闭键显示「关闭」而不是 Esc 键帽；零结果动作按钮触屏 ≥ 44px', async ({ page }) => {
    await waitReady(page);
    await openSearch(page, '完全不存在xyz');
    const dialog = page.getByRole('dialog', { name: COPY.searchTitle });
    const close = dialog.getByRole('button', { name: COPY.close });
    await expect(close).toHaveText(COPY.close);
    await expect(close).not.toHaveText('Esc');
    const write = dialog.getByRole('button', { name: searchRecoverWrite('完全不存在xyz') });
    const box = await write.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    const clearBox = await dialog.getByRole('button', { name: COPY.searchRecoverClear }).boundingBox();
    expect(clearBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    await close.click();
    await expect(page.getByRole('dialog', { name: COPY.searchTitle })).toHaveCount(0);
  });
});
