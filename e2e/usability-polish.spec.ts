import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { SEND_KEY, makeNote, sendNote, trackErrors, waitReady } from './helpers.ts';

async function openNewDoc(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: '知识库', exact: true }).click();
  await expect(page).toHaveURL(/#\/docs$/);
  await page.getByRole('button', { name: DOCS_COPY.docsNewKb }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(DOCS_COPY.docsKbNameLabel).fill(title);
  await dialog.getByRole('button', { name: DOCS_COPY.docsCreate }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
  await page.locator('.docs-rail-new').click();
  await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsNewDoc }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
  await expect(page.getByRole('heading', { name: DOCS_COPY.docsUnnamed })).toBeVisible();
}

test.describe('功能视角体验打磨（M154-01）', () => {
  test('输入台以 #标签 结尾、补全浮层打开时按发送快捷键仍能记下并解析标签', async ({ page }) => {
    await waitReady(page);
    const composer = page.locator('[aria-label="笔记内容"][contenteditable]');
    await composer.click();
    await composer.pressSequentially('句尾标签也要发得出去 #产品');
    await expect(page.locator('#rich-completion-listbox')).toBeVisible();
    await composer.press(SEND_KEY);
    const card = page.locator('.memo-item', { hasText: '句尾标签也要发得出去' });
    await expect(card).toHaveCount(1);
    await expect(card.locator('.tag-inline', { hasText: '#产品' })).toBeVisible();
    await expect(composer).toHaveText('');
    await expect(page.locator('#rich-completion-listbox')).toHaveCount(0);
  });

  test('每日回顾点「写一句回应」后输入框已聚焦，可直接键入并按 Enter 提交', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const old = Date.now() - 10 * 86_400_000;
    await page.evaluate((note) => {
      const store = (window as unknown as { __noteTest?: { store: { putNote: (n: unknown) => void } } }).__noteTest?.store;
      store?.putNote(note);
    }, makeNote('22222222-2222-4222-8222-000000000002', '#复盘 十天前的回顾笔记：当时以为问题在工具，其实在整理的节奏。', old));
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/review';
    });
    await expect(page.locator('.review-card')).toContainText('当时以为问题在工具');
    await page.getByRole('button', { name: COPY.reviewReply }).click();
    const input = page.locator('.review-reply-input');
    await expect(input).toBeVisible();
    await expect(input).toBeFocused();
    await page.keyboard.type('现在回头看，整理的节奏才是关键。');
    await page.keyboard.press('Enter');
    // 完成页自带「写给今天的话」也用 .review-reply-input，这里认回顾舞台的回应区是否收起
    await expect(page.locator('.review-reply')).toHaveCount(0);
    await expect(page.locator('.review-done-title')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('空白文档阅读态显示「开始写」引导，点击进入编辑器；写下正文后引导消失', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '空白引导');
    const empty = page.locator('.docs-paper .docs-empty');
    await expect(empty).toBeVisible();
    await expect(empty).toContainText(DOCS_COPY.docsEmptyTitle);
    await empty.getByRole('button', { name: DOCS_COPY.docsEmptyAction }).click();
    await expect(page.locator('[data-docs-editor]')).toBeVisible();
    await page.locator('.ProseMirror').click();
    await page.keyboard.type('第一段正文');
    await page.waitForTimeout(700);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await expect(page.locator('.docs-paper')).toContainText('第一段正文');
    await expect(page.locator('.docs-paper .docs-empty')).toHaveCount(0);
  });

  test('回收站卡片头部直接露出「恢复」，一键放回时间线', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '误删的笔记一键回来 #整理');
    const card = page.locator('.memo-item', { hasText: '误删的笔记一键回来' });
    await card.locator('.memo-more').click();
    await page.getByRole('menu').getByRole('menuitem', { name: COPY.deleteNote }).click();
    await page.evaluate(() => {
      location.hash = '#/trash';
    });
    const item = page.locator('.trash-view .memo-item', { hasText: '误删的笔记一键回来' });
    await expect(item).toHaveCount(1);
    const restore = item.getByRole('button', { name: COPY.restore, exact: true });
    await expect(restore).toBeVisible();
    await restore.click();
    await expect(item).toHaveCount(0);
    await expect(page.locator('.trash-view .empty-state')).toHaveText(COPY.trashEmpty);
    await page.evaluate(() => {
      location.hash = '#/';
    });
    await expect(page.locator('.memo-item', { hasText: '误删的笔记一键回来' })).toHaveCount(1);
  });
});