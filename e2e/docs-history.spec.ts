import { expect, test, type Page } from '@playwright/test';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { trackErrors, waitReady } from './helpers.ts';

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

async function enterEdit(page: Page): Promise<void> {
  await expect(page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true })).toBeVisible();
  await expect(async () => {
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    await expect(page.locator('[data-docs-editor]')).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 15000 });
}

async function openHistory(page: Page): Promise<void> {
  const btn = page.getByRole('button', { name: DOCS_COPY.docsHistoryTitle, exact: true });
  await expect(btn).toHaveAttribute('aria-expanded', 'false');
  await btn.click();
  await expect(btn).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('dialog', { name: DOCS_COPY.docsHistoryTitle })).toBeVisible();
}

test.describe('本机版本历史（M68-05）', () => {
  test('保存两版后抽屉列出条目、选中就地 diff、命名/恢复/反悔/删除', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await openNewDoc(page, '历史文档');

    await enterEdit(page);
    await page.locator('.ProseMirror').click();
    await page.keyboard.type('第一版正文');
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await expect(page.locator('.docs-paper')).toContainText('第一版正文');

    // 推进 61s，绕开历史 60s 合并窗口，制造第二个独立快照
    await page.clock.install();
    await page.clock.fastForward(61_000);

    await enterEdit(page);
    await page.locator('.ProseMirror').click();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('第二版新增');
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await expect(page.locator('.docs-paper')).toContainText('第二版新增');

    await openHistory(page);
    const drawer = page.getByRole('dialog', { name: DOCS_COPY.docsHistoryTitle });
    const rows = drawer.locator('.docs-history-row');
    await expect(rows).toHaveCount(2);
    // 字数变化（+N / −M）与首行预览
    await expect(drawer.locator('.docs-history-delta').first()).toContainText(/^\+\d+ \/ −\d+$/);
    await expect(rows.first().locator('.docs-history-preview')).toContainText('第一版正文');

    // 选中较旧一条 → 正文区就地显示差异（只读）
    await rows.nth(1).click();
    const diff = page.locator('.docs-history-diff');
    await expect(diff).toBeVisible();
    await expect(diff.locator('.docs-diff-row.is-add')).toContainText('第二版新增');
    await expect(diff.locator('.docs-diff-row.is-del')).toHaveCount(0);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: DOCS_COPY.docsHistoryRestore })).toBeVisible();
    await expect(page.getByRole('button', { name: DOCS_COPY.docsHistoryCopy })).toBeVisible();

    // 重命名（只改本机名称）
    const items = drawer.locator('.docs-history-item');
    await items.nth(1).getByRole('button', { name: /^重命名版本/ }).click();
    await drawer.getByLabel(DOCS_COPY.docsHistoryRenameLabel).fill('初稿');
    await drawer.getByRole('button', { name: DOCS_COPY.docsHistorySaveName }).click();
    await expect(rows.nth(1).locator('.docs-history-name')).toHaveText('初稿');

    // 复制此版本不报错
    await page.getByRole('button', { name: DOCS_COPY.docsHistoryCopy }).click();

    // 恢复此版本：正文回退，当前版本仍留在历史中可反悔
    await page.getByRole('button', { name: DOCS_COPY.docsHistoryRestore }).click();
    await expect(page.locator('.docs-paper')).toContainText('第一版正文');
    await expect(page.locator('.docs-paper')).not.toContainText('第二版新增');
    await expect(drawer.locator('.docs-history-row')).toHaveCount(3);

    // 再恢复「第二版」即可反悔
    await rows.nth(1).click();
    await page.getByRole('button', { name: DOCS_COPY.docsHistoryRestore }).click();
    await expect(page.locator('.docs-paper')).toContainText('第二版新增');
    await expect(drawer.locator('.docs-history-row')).toHaveCount(4);

    // 单条删除
    const delBtn = drawer.locator('.docs-history-item').filter({ hasText: '初稿' }).getByRole('button', { name: /删除版本/ });
    await delBtn.click();
    await expect(drawer.locator('.docs-history-row')).toHaveCount(3);
    await expect(drawer.getByText('初稿')).toHaveCount(0);

    // Esc 关闭抽屉，正文回到当前文档
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
    await expect(page.locator('.docs-paper')).toContainText('第二版新增');
    expect(errors).toEqual([]);
  });

  test('历史为空给出说明；Esc 依次取消选中与关闭抽屉', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '空白历史');
    await openHistory(page);
    const drawer = page.getByRole('dialog', { name: DOCS_COPY.docsHistoryTitle });
    await expect(drawer).toContainText(DOCS_COPY.docsHistoryEmpty);
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
  });
});
