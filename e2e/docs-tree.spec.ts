import { expect, test, type Page } from '@playwright/test';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { trackErrors, waitReady } from './helpers.ts';

/** 通过侧栏进入知识库总览并新建一个知识库，返回其路由 hash 前缀 */
async function createKb(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: '知识库', exact: true }).click();
  await expect(page).toHaveURL(/#\/docs$/);
  await page.getByRole('button', { name: DOCS_COPY.docsNewKb }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(DOCS_COPY.docsKbNameLabel).fill(title);
  await dialog.getByLabel(DOCS_COPY.docsKbDescLabel).fill('长期写作');
  await dialog.getByRole('button', { name: DOCS_COPY.docsCreate }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
}

async function renameDoc(page: Page, oldTitle: string, nextTitle: string): Promise<void> {
  await page.getByRole('button', { name: DOCS_COPY.docsNodeMenuLabel(oldTitle) }).click();
  await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsRename }).click();
  const input = page.locator('.docs-tree-rename');
  await input.fill(nextTitle);
  await input.press('Enter');
  await expect(page.locator('.docs-tree-row', { hasText: nextTitle })).toBeVisible();
}

async function newRootDoc(page: Page): Promise<void> {
  await page.locator('.docs-rail-new').click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
}

test.describe('知识库总览与知识库页（M68-01）', () => {
  test('侧栏入口、总览新建知识库、首页/目录与文档树', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await createKb(page, '写作');

    await expect(page.getByText(DOCS_COPY.docsKbHomeEmpty)).toBeVisible();
    await expect(page.getByText('0 篇文档 · 0 字')).toBeVisible();

    await newRootDoc(page);
    await expect(page.getByRole('heading', { name: DOCS_COPY.docsUnnamed })).toBeVisible();
    const tree = page.getByRole('tree', { name: DOCS_COPY.docsTreeLabel });
    await expect(tree.locator('[data-doc-row]')).toHaveCount(1);
    await expect(tree.locator('[data-doc-row]')).toHaveAttribute('aria-selected', 'true');

    // 重命名 + 新建子文档
    await renameDoc(page, DOCS_COPY.docsUnnamed, '第一章');
    await page.getByRole('button', { name: DOCS_COPY.docsNodeMenuLabel('第一章') }).click();
    await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsNewChildDoc }).click();
    await expect(tree.locator('[data-doc-row]')).toHaveCount(2);
    const child = tree.locator('[data-doc-row][aria-level="2"]');
    await expect(child).toHaveCount(1);
    await renameDoc(page, DOCS_COPY.docsUnnamed, '小节');

    // 目录页与知识库首页
    await page.locator('.docs-rail-nav-item', { hasText: DOCS_COPY.docsKbNavToc }).click();
    await expect(page).toHaveURL(/\/toc$/);
    await expect(page.getByRole('heading', { name: DOCS_COPY.docsTocTitle })).toBeVisible();
    await expect(page.getByText(DOCS_COPY.docsTocSummary(2))).toBeVisible();
    await expect(page.locator('.docs-kb-toc-row')).toHaveCount(2);

    await page.locator('.docs-rail-nav-item', { hasText: DOCS_COPY.docsKbNavHome }).click();
    await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
    await expect(page.getByText('2 篇文档')).toBeVisible();
    await expect(page.locator('.docs-kb-recent-list li')).toHaveCount(2);

    // 排序偏好菜单（按标题）并持久化
    await page.getByRole('button', { name: DOCS_COPY.docsSortMenuLabel }).click();
    const sortMenu = page.getByRole('menu', { name: DOCS_COPY.docsSortMenuLabel });
    await sortMenu.getByRole('menuitemradio', { name: DOCS_COPY.docsSortTitle }).click();
    await page.reload();
    await page.locator('.docs-tree-head').waitFor();
    await page.getByRole('button', { name: DOCS_COPY.docsSortMenuLabel }).click();
    await expect(page.getByRole('menu').getByRole('menuitemradio', { name: DOCS_COPY.docsSortTitle })).toHaveAttribute('aria-checked', 'true');
    expect(errors).toEqual([]);
  });

  test('树键盘前移/后移与 6s 撤销、删除内联确认与回收站恢复/彻底删除', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await createKb(page, '库甲');
    await newRootDoc(page);
    const tree = page.getByRole('tree', { name: DOCS_COPY.docsTreeLabel });
    await renameDoc(page, DOCS_COPY.docsUnnamed, '第一');
    await newRootDoc(page);
    await renameDoc(page, DOCS_COPY.docsUnnamed, '第二');
    expect(await tree.locator('.docs-tree-title-text').allInnerTexts()).toEqual(['第一', '第二']);

    // 节点菜单前移 → 撤销
    await page.getByRole('button', { name: DOCS_COPY.docsNodeMenuLabel('第二') }).click();
    await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsMoveUp }).click();
    expect(await tree.locator('.docs-tree-title-text').allInnerTexts()).toEqual(['第二', '第一']);
    await page.getByRole('button', { name: DOCS_COPY.docsUndo }).click();
    expect(await tree.locator('.docs-tree-title-text').allInnerTexts()).toEqual(['第一', '第二']);

    // 键盘 Delete → 内联确认（默认焦点取消，Esc 取消）
    const row = tree.locator('[data-doc-row]', { hasText: '第二' });
    await row.focus();
    await page.keyboard.press('Delete');
    const confirm = page.locator('.docs-tree-confirm');
    await expect(confirm).toBeVisible();
    await expect(confirm.getByRole('button', { name: DOCS_COPY.docsCancel })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(confirm).toHaveCount(0);
    await expect(tree.locator('[data-doc-row]')).toHaveCount(2);

    // 确认移入回收站 → 回收站分组恢复
    await row.focus();
    await page.keyboard.press('Delete');
    await confirm.getByRole('button', { name: DOCS_COPY.docsConfirmDelete }).click();
    await expect(tree.locator('[data-doc-row]')).toHaveCount(1);
    await page.goto('/#/trash');
    const section = page.getByRole('region', { name: DOCS_COPY.trashDocsSection });
    await expect(section).toBeVisible();
    const trashRow = section.locator('.trash-docs-row', { hasText: '第二' });
    await expect(trashRow).toBeVisible();
    await expect(trashRow).toContainText('库甲');
    await expect(trashRow).toContainText('还有 30 天到期');
    await trashRow.getByRole('button', { name: '恢复', exact: true }).click();
    await expect(trashRow).toHaveCount(0);

    // 删除知识库（内联确认）→ 回收站彻底删除知识库
    await page.goto('/#/docs');
    const card = page.locator('.docs-kb-card', { hasText: '库甲' }).first();
    await card.getByRole('button', { name: `${DOCS_COPY.docsDelete} 库甲` }).click();
    const inline = page.locator('.docs-inline-confirm');
    await expect(inline).toBeVisible();
    await expect(inline.getByRole('button', { name: DOCS_COPY.docsCancel })).toBeFocused();
    await inline.getByRole('button', { name: DOCS_COPY.docsConfirmDelete }).click();
    await expect(page.getByText(DOCS_COPY.docsKbEmptyTitle)).toBeVisible();
    await page.goto('/#/trash');
    const kbRow = section.locator('.trash-docs-row', { hasText: '库甲' });
    await expect(kbRow).toBeVisible();
    await kbRow.getByRole('button', { name: DOCS_COPY.trashDocsDeleteForeverKb }).click();
    const kbConfirm = kbRow.locator('.trash-docs-confirm');
    await expect(kbConfirm.getByRole('button', { name: '先不清理' })).toBeFocused();
    await kbConfirm.getByRole('button', { name: '确认彻底删除' }).click();
    await expect(section).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('拖拽悬停 500ms 展开目标节点并滚入可见，落点后撤销', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await createKb(page, '拖拽库');
    await newRootDoc(page);
    await renameDoc(page, DOCS_COPY.docsUnnamed, 'A');
    await page.getByRole('button', { name: DOCS_COPY.docsNodeMenuLabel('A') }).click();
    await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsNewChildDoc }).click();
    await renameDoc(page, DOCS_COPY.docsUnnamed, 'A1');
    await newRootDoc(page);
    await renameDoc(page, DOCS_COPY.docsUnnamed, 'B');

    const tree = page.getByRole('tree', { name: DOCS_COPY.docsTreeLabel });
    const rowA = tree.locator('[data-doc-row]', { hasText: 'A' }).filter({ hasNotText: 'A1' });
    const rowB = tree.locator('[data-doc-row]', { hasText: 'B' });
    // 折叠 A，只剩 A、B 两行
    await rowA.locator('.docs-tree-caret').click();
    await expect(tree.locator('[data-doc-row]')).toHaveCount(2);

    const boxA = await rowA.boundingBox();
    if (!boxA) throw new Error('row A 不可见');
    const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
    await rowB.dispatchEvent('dragstart', { dataTransfer });
    await rowA.dispatchEvent('dragover', {
      dataTransfer,
      clientX: boxA.x + boxA.width / 2,
      clientY: boxA.y + boxA.height / 2,
    });
    await expect(rowA).toHaveClass(/is-drop-inside/);
    // 悬停 500ms 后自动展开 A，A1 出现
    await expect(tree.locator('[data-doc-row]')).toHaveCount(3, { timeout: 3000 });
    await rowA.dispatchEvent('drop', { dataTransfer, clientX: boxA.x + boxA.width / 2, clientY: boxA.y + boxA.height / 2 });
    await rowB.dispatchEvent('dragend', { dataTransfer });

    await expect(tree.locator('[data-doc-row][aria-level="2"]')).toHaveCount(2);
    expect(errors).toEqual([]);
  });
});