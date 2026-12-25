import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { BLOCK_INSERT_ITEMS } from '../apps/web/src/design/docsSlashItems.ts';
import { trackErrors, waitReady } from './helpers.ts';

async function openEditor(page: Page, title: string): Promise<void> {
  await waitReady(page);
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
  await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
  await expect(page.locator('[data-docs-editor]')).toBeVisible();
  await expect(page.locator('.ProseMirror')).toBeVisible();
  await page.waitForTimeout(250);
}

function handle(page: Page) {
  return page.locator('.docs-block-handle');
}

async function typeThreeBlocks(page: Page): Promise<void> {
  const pm = page.locator('.ProseMirror');
  await pm.click();
  await page.keyboard.type('第一块');
  await page.keyboard.press('Enter');
  await page.keyboard.type('第二块');
  await page.keyboard.press('Enter');
  await page.keyboard.type('第三块');
  await expect(pm.locator(':scope > p')).toHaveCount(3);
}

async function dragGripToY(page: Page, y: number, steps = 8): Promise<void> {
  const grip = handle(page).locator('.docs-block-handle-grip');
  const box = await grip.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.down();
  await page.mouse.move(box!.x + box!.width / 2, y, { steps });
}

test.describe('编辑态块首手柄与重排（M88-03）', () => {
  test('悬停显示「+」与拖拽柄，移出与滚动后隐藏', async ({ page }) => {
    const errors = trackErrors(page);
    await openEditor(page, '块手柄');
    const pm = page.locator('.ProseMirror');
    await pm.hover();
    await expect(handle(page).getByRole('button', { name: DOCS_COPY.docsBlockHandleAdd, exact: true })).toBeVisible();
    await expect(handle(page).getByRole('button', { name: DOCS_COPY.docsBlockHandleDrag, exact: true })).toBeVisible();
    await page.mouse.move(8, 500);
    await expect(handle(page)).toHaveCount(0, { timeout: 2000 });

    // 长文滚动后隐藏
    await page.getByRole('button', { name: DOCS_COPY.docsSourceMode, exact: true }).click();
    const cm = page.locator('.cm-content');
    await expect(cm).toBeVisible();
    await cm.click();
    await page.keyboard.press('Meta+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.insertText(Array.from({ length: 40 }, (_, i) => `第 ${i + 1} 段长文，用于滚动隐藏手柄。`).join('\n\n'));
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: DOCS_COPY.docsWysiwygMode, exact: true }).click();
    await expect(pm).toBeVisible();
    await pm.locator('p').nth(2).hover();
    await expect(handle(page)).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 300));
    await page.waitForTimeout(250);
    await expect(handle(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('点「+」在目标块上方插入空块并打开同源插入菜单；键盘 / Esc / 外点关闭', async ({ page }) => {
    await openEditor(page, '块插入菜单');
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('目标段落');
    await pm.locator('p').first().hover();
    await handle(page).getByRole('button', { name: DOCS_COPY.docsBlockHandleAdd, exact: true }).click();
    const menu = page.getByRole('listbox', { name: DOCS_COPY.docsBlockMenuLabel });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('option')).toHaveText(BLOCK_INSERT_ITEMS.map((item) => item.label));
    await expect(pm.locator(':scope > *')).toHaveCount(2);
    await expect(pm.locator(':scope > *').first()).toHaveText('');

    // 键盘 ↓ 选二级标题、Enter 应用
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(menu).toHaveCount(0);
    await expect(pm.locator('h2')).toHaveText('');
    await page.keyboard.type('上方标题');
    await expect(pm.locator('h2')).toHaveText('上方标题');
    await expect(pm.locator('p')).toHaveText('目标段落');

    // Esc 只关菜单不退出编辑
    await pm.locator('p').first().hover();
    await handle(page).getByRole('button', { name: DOCS_COPY.docsBlockHandleAdd, exact: true }).click();
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(1);

    // 点击外部关闭
    await pm.locator('p').first().hover();
    await handle(page).getByRole('button', { name: DOCS_COPY.docsBlockHandleAdd, exact: true }).click();
    await expect(menu).toBeVisible();
    await page.locator('.docs-editor-title').click();
    await expect(menu).toHaveCount(0);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(1);

    const a11y = await new AxeBuilder({ page }).analyze();
    expect(
      a11y.violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => `${v.id}: ${v.help}`),
    ).toEqual([]);

    await page.waitForTimeout(700);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    const paper = page.locator('.docs-paper');
    await expect(paper.locator('.docs-heading[data-depth="2"]')).toHaveText('上方标题');
    await expect(paper.locator('p').last()).toHaveText('目标段落');
  });

  test('拖拽块重排显示落点线、自动保存与一步 ⌘Z 撤销', async ({ page }) => {
    await openEditor(page, '拖拽重排');
    const pm = page.locator('.ProseMirror');
    await typeThreeBlocks(page);
    const firstBox = await pm.locator(':scope > p').first().boundingBox();
    expect(firstBox).not.toBeNull();

    await pm.locator(':scope > p').nth(2).hover();
    await expect(handle(page)).toBeVisible();
    await dragGripToY(page, firstBox!.y + 2);
    await expect(page.locator('.docs-block-drop-line')).toBeVisible();
    await page.mouse.up();
    await expect(page.locator('.docs-block-drop-line')).toHaveCount(0);
    await expect(pm.locator(':scope > p')).toHaveText(['第三块', '第一块', '第二块']);

    // 一次拖拽一步 ⌘Z 撤销
    await page.keyboard.press('Meta+z');
    await expect(pm.locator(':scope > p')).toHaveText(['第一块', '第二块', '第三块']);

    // 再次拖拽并保存，退出后与重新打开保持顺序
    await pm.locator(':scope > p').nth(2).hover();
    await dragGripToY(page, firstBox!.y + 2);
    await page.mouse.up();
    await expect(pm.locator(':scope > p')).toHaveText(['第三块', '第一块', '第二块']);
    await page.waitForTimeout(800);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await expect(page.locator('.docs-paper p')).toHaveText(['第三块', '第一块', '第二块']);
    await page.reload();
    await expect(page.locator('.docs-paper p')).toHaveText(['第三块', '第一块', '第二块']);
  });

  test('Esc 取消拖拽不改顺序；手柄菜单键盘上移 / 下移 / 删除块与撤销', async ({ page }) => {
    await openEditor(page, '块菜单操作');
    const pm = page.locator('.ProseMirror');
    await typeThreeBlocks(page);
    const firstBox = await pm.locator(':scope > p').first().boundingBox();
    expect(firstBox).not.toBeNull();

    // Esc 取消拖拽
    await pm.locator(':scope > p').nth(1).hover();
    await dragGripToY(page, firstBox!.y + 2);
    await expect(page.locator('.docs-block-drop-line')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.docs-block-drop-line')).toHaveCount(0);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(1);
    await expect(pm.locator(':scope > p')).toHaveText(['第一块', '第二块', '第三块']);
    await page.mouse.up();

    // 点击拖拽柄打开块操作菜单；键盘 ↓ 选中「下移」后 Enter
    await pm.locator(':scope > p').nth(1).hover();
    await handle(page).locator('.docs-block-handle-grip').click();
    const menu = page.getByRole('menu', { name: DOCS_COPY.docsBlockActionsLabel });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem')).toHaveText([
      DOCS_COPY.docsBlockMoveUp,
      DOCS_COPY.docsBlockMoveDown,
      DOCS_COPY.docsBlockDelete,
    ]);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(menu).toHaveCount(0);
    await expect(pm.locator(':scope > p')).toHaveText(['第一块', '第三块', '第二块']);

    // 再次打开菜单点击删除块，再一步 ⌘Z 撤销
    await pm.locator(':scope > p').nth(2).hover();
    await handle(page).locator('.docs-block-handle-grip').click();
    await menu.getByRole('menuitem', { name: DOCS_COPY.docsBlockDelete }).click();
    await expect(pm.locator(':scope > p')).toHaveText(['第一块', '第三块']);
    await page.keyboard.press('Meta+z');
    await expect(pm.locator(':scope > p')).toHaveText(['第一块', '第三块', '第二块']);
  });

  test('390 窄屏点按手柄可打开块操作菜单并上移，不遮挡正文且无横向溢出', async ({ page }) => {
    await openEditor(page, '窄屏块操作');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    const pm = page.locator('.ProseMirror');
    await typeThreeBlocks(page);
    await pm.locator(':scope > p').nth(2).click();
    await expect(handle(page)).toBeVisible();
    const hb = await handle(page).boundingBox();
    expect(hb).not.toBeNull();
    expect(hb!.x).toBeGreaterThanOrEqual(0);
    expect(hb!.x + hb!.width).toBeLessThanOrEqual(390);
    await handle(page).locator('.docs-block-handle-grip').click();
    const menu = page.getByRole('menu', { name: DOCS_COPY.docsBlockActionsLabel });
    await expect(menu).toBeVisible();
    const mb = await menu.boundingBox();
    expect(mb).not.toBeNull();
    expect(mb!.x).toBeGreaterThanOrEqual(0);
    expect(mb!.x + mb!.width).toBeLessThanOrEqual(390);
    const a11y = await new AxeBuilder({ page }).analyze();
    expect(
      a11y.violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => `${v.id}: ${v.help}`),
    ).toEqual([]);
    await menu.getByRole('menuitem', { name: DOCS_COPY.docsBlockMoveUp }).click();
    await expect(pm.locator(':scope > p')).toHaveText(['第一块', '第三块', '第二块']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});
