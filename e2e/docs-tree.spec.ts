import { expect, test, type Page } from '@playwright/test';
import { DOC_ICONS } from '@note/core';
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
  await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsNewDoc }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
}

test.describe('知识库总览与知识库页（M68-01）', () => {
  test('侧栏入口、总览新建知识库、首页/目录与文档树', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await createKb(page, '写作');

    await expect(page.getByText(DOCS_COPY.docsKbHomeEmpty)).toBeVisible();
    await expect(page.getByText('0 篇文档 · 0 字')).toBeVisible();
    // 未选中文档时目录行不显示「定位当前文档」
    await expect(page.getByRole('button', { name: DOCS_COPY.docsLocateCurrent })).toHaveCount(0);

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

    // 目录行「定位当前文档」：仅选中文档时出现，点击滚回当前行
    await expect(page.getByRole('button', { name: DOCS_COPY.docsLocateCurrent })).toBeVisible();
    await page.getByRole('button', { name: DOCS_COPY.docsLocateCurrent }).click();

    // 目录行整行点击打开「目录 / 全部文档」菜单，选「目录」进入目录页
    await page.getByRole('button', { name: DOCS_COPY.docsKbNavToc, exact: true }).click();
    const dirMenu = page.getByRole('menu', { name: DOCS_COPY.docsKbNavToc });
    await expect(dirMenu.getByRole('menuitemradio', { name: DOCS_COPY.docsKbNavToc })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(dirMenu.getByRole('menuitemradio', { name: DOCS_COPY.docsAllDocs })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await dirMenu.getByRole('menuitemradio', { name: DOCS_COPY.docsKbNavToc }).click();
    await expect(page).toHaveURL(/\/toc$/);
    await expect(page.getByRole('button', { name: DOCS_COPY.docsLocateCurrent })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: DOCS_COPY.docsTocTitle })).toBeVisible();
    await expect(page.getByText(DOCS_COPY.docsTocSummary(2))).toBeVisible();
    await expect(page.locator('.docs-kb-toc-row')).toHaveCount(2);

    await page.locator('.docs-rail-nav-item', { hasText: DOCS_COPY.docsKbNavHome }).click();
    await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
    await expect(page.getByText('2 篇文档')).toBeVisible();
    await expect(page.locator('.docs-kb-recent')).toHaveCount(0);
    await expect(page.locator('.docs-kb-dir .docs-kb-toc-row')).toHaveCount(2);

    // 目录栏参照语雀：移除「文档树」标题与排序菜单，目录行改为「全部折叠 / 全部展开」
    await expect(page.locator('.docs-tree-head')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '排序方式' })).toHaveCount(0);
    await page.getByRole('button', { name: DOCS_COPY.docsCollapseAll }).click();
    await expect(tree.locator('[data-doc-row]')).toHaveCount(1);
    await page.getByRole('button', { name: DOCS_COPY.docsExpandAll }).click();
    await expect(tree.locator('[data-doc-row]')).toHaveCount(2);

    // 目录行切到「全部文档」：左栏平铺全部文档，不再显示折叠按钮；切回目录后进入目录页
    await page.getByRole('button', { name: DOCS_COPY.docsKbNavToc, exact: true }).click();
    await page
      .getByRole('menu', { name: DOCS_COPY.docsKbNavToc })
      .getByRole('menuitemradio', { name: DOCS_COPY.docsAllDocs })
      .click();
    const flat = page.locator('.docs-flat-list');
    await expect(flat.locator('.docs-flat-row')).toHaveCount(2);
    await expect(page.getByRole('tree', { name: DOCS_COPY.docsTreeLabel })).toHaveCount(0);
    await expect(page.getByRole('button', { name: DOCS_COPY.docsCollapseAll })).toHaveCount(0);
    await page.getByRole('button', { name: DOCS_COPY.docsAllDocs, exact: true }).click();
    await expect(
      page
        .getByRole('menu', { name: DOCS_COPY.docsKbNavToc })
        .getByRole('menuitemradio', { name: DOCS_COPY.docsAllDocs }),
    ).toHaveAttribute('aria-checked', 'true');
    await page
      .getByRole('menu', { name: DOCS_COPY.docsKbNavToc })
      .getByRole('menuitemradio', { name: DOCS_COPY.docsKbNavToc })
      .click();
    await expect(page).toHaveURL(/\/toc$/);
    await expect(page.getByRole('tree', { name: DOCS_COPY.docsTreeLabel })).toContainText('第一章');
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

    // 确认移入回收站 → 重新打开这篇已删文档，给出「去回收站」入口 → 回收站分组恢复
    const deletedDocUrl = page.url();
    await row.focus();
    await page.keyboard.press('Delete');
    await confirm.getByRole('button', { name: DOCS_COPY.docsConfirmDelete }).click();
    await expect(tree.locator('[data-doc-row]')).toHaveCount(1);
    await page.goto(deletedDocUrl);
    await expect(page.locator('.docs-state-title')).toHaveText(DOCS_COPY.docsDeletedTitle);
    await page.getByRole('button', { name: DOCS_COPY.docsGoTrash }).click();
    await expect(page.getByRole('dialog', { name: '设置' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => location.hash)).toContain('#/settings/trash');
    const section = page.getByRole('region', { name: DOCS_COPY.trashDocsSection });
    await expect(section).toBeVisible();
    const trashRow = section.locator('.trash-docs-row', { hasText: '第二' });
    await expect(trashRow).toBeVisible();
    await expect(trashRow).toContainText('库甲');
    await expect(trashRow).toContainText('还有 30 天到期');
    await trashRow.getByRole('button', { name: '恢复', exact: true }).click();
    await expect(trashRow).toHaveCount(0);

    // 删除知识库（卡片「…」菜单 → 内联确认）→ 回收站彻底删除知识库
    await page.goto('/#/docs');
    const card = page.locator('.docs-kb-card', { hasText: '库甲' }).first();
    await card.hover();
    await expect(card.getByRole('button', { name: `${DOCS_COPY.docsDelete} 库甲` })).toHaveCount(0);
    await card.getByRole('button', { name: DOCS_COPY.docsMenuLabel('库甲') }).click();
    await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsDelete }).click();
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

  test('总览常用紧凑条可折叠并记本机、全部卡片操作在「…」菜单；首页置顶/更多入口与 ⌘J', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await createKb(page, '常用库');
    await page.getByRole('button', { name: DOCS_COPY.docsBackToOverview }).click();
    await page.getByRole('button', { name: DOCS_COPY.docsNewKb }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(DOCS_COPY.docsKbNameLabel).fill('第二库');
    await dialog.getByLabel(DOCS_COPY.docsKbDescLabel).fill('置顶用的库');
    await dialog.getByRole('button', { name: DOCS_COPY.docsCreate }).click();
    await expect(page).toHaveURL(/#\/docs\/[^/]+$/);

    // 知识库首页头：置顶（aria-pressed）
    const pinBtn = page.getByRole('button', { name: DOCS_COPY.docsPin, exact: true });
    await expect(pinBtn).toHaveAttribute('aria-pressed', 'false');
    await pinBtn.click();
    await expect(page.getByRole('button', { name: DOCS_COPY.docsUnpin, exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await page.getByRole('button', { name: DOCS_COPY.docsBackToOverview }).click();
    await expect(page).toHaveURL(/#\/docs$/);
    // 常用区为紧凑入口条（图标 + 名称 + 单行描述），不显示「已置顶」角标
    const strip = page.locator('#docs-pinned-strip');
    await expect(strip.locator('.docs-kb-strip-item')).toHaveCount(1);
    await expect(strip).toContainText('第二库');
    await expect(strip).toContainText('置顶用的库');
    await expect(strip.getByText(DOCS_COPY.docsPinnedBadge)).toHaveCount(0);
    await expect(page.locator('.docs-kb-card')).toHaveCount(2);

    // 整组折叠 → 刷新仍折叠 → 再展开
    const toggle = page.getByRole('button', { name: DOCS_COPY.docsKbPinnedToggle(false) });
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await toggle.click();
    await expect(page.locator('#docs-pinned-strip')).toBeHidden();
    await page.reload();
    await expect(page.getByRole('button', { name: DOCS_COPY.docsKbPinnedToggle(true) })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await expect(page.locator('#docs-pinned-strip')).toBeHidden();
    await page.getByRole('button', { name: DOCS_COPY.docsKbPinnedToggle(true) }).click();
    await expect(strip.locator('.docs-kb-strip-item')).toHaveCount(1);

    // 紧凑条「…」菜单可取消置顶
    const stripItem = strip.locator('.docs-kb-strip-item');
    await stripItem.hover();
    await stripItem.getByRole('button', { name: DOCS_COPY.docsMenuLabel('第二库') }).click();
    await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsUnpin }).click();
    await expect(page.locator('#docs-pinned-strip')).toHaveCount(0);

    // 进入知识库页：首页头的更多菜单删除入口（内联确认，默认焦点取消）
    await page.locator('.docs-kb-card', { hasText: '第二库' }).locator('.docs-kb-card-link').click();
    await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
    await page.getByRole('button', { name: DOCS_COPY.docsKbActions }).click();
    await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsDelete }).click();
    const confirm = page.locator('.docs-kb-delete-confirm');
    await expect(confirm).toBeVisible();
    await expect(confirm.getByRole('button', { name: DOCS_COPY.docsCancel })).toBeFocused();
    await confirm.getByRole('button', { name: DOCS_COPY.docsCancel }).click();
    await expect(confirm).toHaveCount(0);

    // ⌘J 聚焦左栏库内搜索并全选
    await page.locator('.docs-kb-home-title').click();
    await page.keyboard.press('ControlOrMeta+j');
    const search = page.getByRole('searchbox', { name: DOCS_COPY.docsKbSearchLabel });
    await expect(search).toBeFocused();
    await expect(page.locator('.docs-rail-search-kbd')).toHaveCount(0);
    await search.fill('第二');
    await expect(page.locator('.docs-rail-search-clear')).toBeVisible();
    await search.fill('');
    await expect(page.locator('.docs-rail-search-clear')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('知识库首页：统计口径 ⓘ、可折叠整库目录并记本机（无最近编辑区块）', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await createKb(page, '目录库');
    await page.locator('.docs-rail-new').click();
    await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsNewDoc }).click();
    const tree = page.getByRole('tree', { name: DOCS_COPY.docsTreeLabel });
    await renameDoc(page, DOCS_COPY.docsUnnamed, '父文档');
    await page.getByRole('button', { name: DOCS_COPY.docsNodeMenuLabel('父文档') }).click();
    await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsNewChildDoc }).click();
    await renameDoc(page, DOCS_COPY.docsUnnamed, '子文档');

    await page.locator('.docs-rail-nav-item', { hasText: DOCS_COPY.docsKbNavHome }).click();
    await expect(page).toHaveURL(/#\/docs\/[^/]+$/);

    // 统计 + ⓘ 口径浮层（点击打开、Esc 关闭）
    await expect(page.getByText('2 篇文档')).toBeVisible();
    const infoBtn = page.getByRole('button', { name: DOCS_COPY.docsKbWordsInfoLabel });
    await infoBtn.click();
    await expect(page.getByRole('tooltip')).toContainText(DOCS_COPY.docsKbWordsInfo);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('tooltip')).toHaveCount(0);

    // 整库目录（父文档为可折叠组），不再展示最近编辑
    await expect(page.locator('.docs-kb-recent')).toHaveCount(0);
    const dir = page.locator('.docs-kb-dir');
    await expect(dir.locator('.docs-kb-toc-row')).toHaveCount(2);
    const caret = dir.getByRole('button', { name: DOCS_COPY.docsKbDirCollapse('父文档') });
    await expect(caret).toHaveAttribute('aria-expanded', 'true');
    await caret.click();
    await expect(dir.locator('.docs-kb-toc-row')).toHaveCount(1);
    await expect(dir.getByRole('button', { name: DOCS_COPY.docsKbDirExpand('父文档') })).toHaveAttribute(
      'aria-expanded',
      'false',
    );

    // 折叠状态按库记本机：刷新后仍折叠
    await page.reload();
    await expect(page.locator('.docs-kb-dir .docs-kb-toc-row')).toHaveCount(1);
    await page
      .locator('.docs-kb-dir')
      .getByRole('button', { name: DOCS_COPY.docsKbDirExpand('父文档') })
      .click();
    await expect(page.locator('.docs-kb-dir .docs-kb-toc-row')).toHaveCount(2);

    // 目录页保持平铺全展开（无折叠按钮）
    await page.getByRole('button', { name: DOCS_COPY.docsKbNavToc, exact: true }).click();
    await page
      .getByRole('menu', { name: DOCS_COPY.docsKbNavToc })
      .getByRole('menuitemradio', { name: DOCS_COPY.docsKbNavToc })
      .click();
    await expect(page).toHaveURL(/\/toc$/);
    await expect(page.locator('.docs-kb-dir-list .docs-kb-toc-row')).toHaveCount(2);
    await expect(page.locator('.docs-kb-dir-caret:not(.is-spacer)')).toHaveCount(0);
    await expect(tree.locator('[data-doc-row]')).toHaveCount(2);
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
    await rowA.dispatchEvent('drop', {
      dataTransfer,
      clientX: boxA.x + boxA.width / 2,
      clientY: boxA.y + boxA.height / 2,
    });
    await rowB.dispatchEvent('dragend', { dataTransfer });

    await expect(tree.locator('[data-doc-row][aria-level="2"]')).toHaveCount(2);
    expect(errors).toEqual([]);
  });

  test('进入知识库后收起主界面左栏，返回总览后恢复', async ({ page }) => {
    await waitReady(page);
    await expect(page.locator('.sidebar')).toBeVisible();
    // 总览仍保留主侧栏作为回笔记的入口
    await page.getByRole('button', { name: '知识库', exact: true }).click();
    await expect(page).toHaveURL(/#\/docs$/);
    await expect(page.locator('.sidebar')).toBeVisible();
    await page.getByRole('button', { name: DOCS_COPY.docsNewKb }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(DOCS_COPY.docsKbNameLabel).fill('整屏知识库');
    await dialog.getByRole('button', { name: DOCS_COPY.docsCreate }).click();
    await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
    await expect(page.locator('.sidebar')).toHaveCount(0);
    await expect(page.locator('.docs-rail')).toBeVisible();
    await newRootDoc(page);
    await expect(page.locator('.sidebar')).toHaveCount(0);
    await expect(page.locator('.docs-rail')).toBeVisible();
    await expect(page.locator('.docs-paper')).toBeVisible();
    await page.getByRole('button', { name: DOCS_COPY.docsBackToOverview }).click();
    await expect(page).toHaveURL(/#\/docs$/);
    await expect(page.locator('.sidebar')).toBeVisible();
  });

  test('统一 48 图标：新建知识库选图标、文档图标增删与树行同步', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await page.getByRole('button', { name: '知识库', exact: true }).click();
    await page.getByRole('button', { name: DOCS_COPY.docsNewKb }).first().click();
    const kbDialog = page.getByRole('dialog');
    await expect(kbDialog.locator('.icon-option')).toHaveCount(DOC_ICONS.length + 1);
    await kbDialog.getByRole('button', { name: '📈', exact: true }).click();
    await kbDialog.getByLabel(DOCS_COPY.docsKbNameLabel).fill('增援未来');
    await kbDialog.getByRole('button', { name: DOCS_COPY.docsCreate }).click();
    await expect(page.getByText('📈', { exact: true }).first()).toBeVisible();

    await newRootDoc(page);
    const addTrigger = page.getByRole('button', { name: DOCS_COPY.docsDocIconAdd });
    await addTrigger.click();
    const popover = page.getByRole('dialog', { name: DOCS_COPY.docsDocIconLabel });
    await expect(popover.locator('.icon-option')).toHaveCount(DOC_ICONS.length + 1);
    await popover.getByRole('button', { name: '🎯', exact: true }).click();
    await expect(page.getByRole('button', { name: DOCS_COPY.docsDocIconChange })).toHaveText('🎯');
    const tree = page.getByRole('tree', { name: DOCS_COPY.docsTreeLabel });
    await expect(tree.locator('.docs-tree-icon')).toHaveText('🎯');

    await page.reload();
    await expect(page.getByRole('button', { name: DOCS_COPY.docsDocIconChange })).toHaveText('🎯');
    await expect(page.getByRole('tree', { name: DOCS_COPY.docsTreeLabel }).locator('.docs-tree-icon')).toHaveText('🎯');

    await page.getByRole('button', { name: DOCS_COPY.docsDocIconChange }).click();
    await page
      .getByRole('dialog', { name: DOCS_COPY.docsDocIconLabel })
      .getByRole('button', { name: DOCS_COPY.docsKbIconNone })
      .click();
    await expect(page.getByRole('button', { name: DOCS_COPY.docsDocIconAdd })).toBeVisible();
    await expect(page.getByRole('tree', { name: DOCS_COPY.docsTreeLabel }).locator('.docs-tree-icon')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe('文档树拖动排序（M74-01）', () => {
  test('触屏长按上下拖动重排，轻点仍正常进入文档', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: true });
    const page = await ctx.newPage();
    const errors = trackErrors(page);
    await waitReady(page);
    await createKb(page, '触摸排序');
    for (const title of ['A', 'B', 'C']) {
      await newRootDoc(page);
      await renameDoc(page, DOCS_COPY.docsUnnamed, title);
    }
    // 收窄到抽屉布局，覆盖移动端打开文档树的场景
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.docs-drawer-btn').click();
    await expect(page.locator('.docs-kb-page')).toHaveClass(/is-drawer-open/);
    await page.waitForTimeout(260);
    const tree = page.getByRole('tree', { name: DOCS_COPY.docsTreeLabel });
    await expect(tree.locator('.docs-tree-title-text')).toHaveText(['A', 'B', 'C']);

    const rowOf = (title: string) => tree.locator('[data-doc-row]', { hasText: new RegExp(`^${title}$`) }).first();
    const boxA = await rowOf('A').boundingBox();
    const boxC = await rowOf('C').boundingBox();
    if (!boxA || !boxC) throw new Error('文档树行不可见');
    const cdp = await ctx.newCDPSession(page);
    const x = boxC.x + boxC.width / 2;
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y: boxC.y + boxC.height / 2, id: 1 }],
    });
    await page.waitForTimeout(360);
    await expect(rowOf('C')).toHaveClass(/is-dragging/);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: boxA.y + 6, id: 1 }] });
    await expect(rowOf('A')).toHaveClass(/is-drop-before/);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(tree.locator('.docs-tree-title-text')).toHaveText(['C', 'A', 'B']);

    // 轻点仍进入文档，不被拖动逻辑吞掉
    const boxB = await rowOf('B').boundingBox();
    if (!boxB) throw new Error('B 不可见');
    await page.touchscreen.tap(boxB.x + boxB.width / 2, boxB.y + boxB.height / 2);
    await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  test('列表头拖拽到目标前重排手动顺序并持久化', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await createKb(page, '拖拽重排');
    for (const title of ['B', 'A', 'C']) {
      await newRootDoc(page);
      await renameDoc(page, DOCS_COPY.docsUnnamed, title);
    }
    const tree = page.getByRole('tree', { name: DOCS_COPY.docsTreeLabel });
    await expect(tree.locator('.docs-tree-title-text')).toHaveText(['B', 'A', 'C']);

    const rowA = tree.locator('[data-doc-row]', { hasText: /^A$/ }).first();
    const rowC = tree.locator('[data-doc-row]', { hasText: /^C$/ }).first();
    const boxA = await rowA.boundingBox();
    if (!boxA) throw new Error('A 不可见');
    const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
    await rowC.dispatchEvent('dragstart', { dataTransfer });
    await rowA.dispatchEvent('dragover', {
      dataTransfer,
      clientX: boxA.x + boxA.width / 2,
      clientY: boxA.y + boxA.height * 0.15,
    });
    await expect(rowA).toHaveClass(/is-drop-before/);
    await rowA.dispatchEvent('drop', {
      dataTransfer,
      clientX: boxA.x + boxA.width / 2,
      clientY: boxA.y + boxA.height * 0.15,
    });
    await rowC.dispatchEvent('dragend', { dataTransfer });
    // 手动顺序 B, A, C 中把 C 拖到 A 前 → B, C, A
    await expect(tree.locator('.docs-tree-title-text')).toHaveText(['B', 'C', 'A']);

    await page.reload();
    await expect(page.getByRole('tree', { name: DOCS_COPY.docsTreeLabel }).locator('.docs-tree-title-text')).toHaveText(
      ['B', 'C', 'A'],
    );
    expect(errors).toEqual([]);
  });
});
