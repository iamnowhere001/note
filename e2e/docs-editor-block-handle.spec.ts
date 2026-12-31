import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { BLOCK_PALETTE } from '../apps/web/src/domain/docs/blockPalette.ts';
import { trackErrors, waitReady } from './helpers.ts';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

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

function capsule(page: Page) {
  return handle(page).locator('.docs-block-handle-btn');
}

function blockMenu(page: Page) {
  return page.getByRole('menu', { name: DOCS_COPY.docsBlockMenuLabel });
}

async function openBlockMenu(page: Page, target: Locator): Promise<void> {
  await target.hover();
  await expect(capsule(page)).toBeVisible();
  await capsule(page).click();
  await expect(blockMenu(page)).toBeVisible();
  await expectActiveBg(page, target);
}

async function pickBlockType(page: Page, label: string): Promise<void> {
  await blockMenu(page).getByRole('menuitemradio', { name: label, exact: true }).click();
  await expect(blockMenu(page)).toHaveCount(0);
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

async function expectActiveBg(page: Page, target: Locator): Promise<void> {
  const bg = page.locator('.docs-block-active-bg');
  await expect(bg).toBeVisible();
  const tb = await target.boundingBox();
  const bb = await bg.boundingBox();
  expect(tb).not.toBeNull();
  expect(bb).not.toBeNull();
  expect(bb!.y).toBeLessThanOrEqual(tb!.y + 2);
  expect(bb!.y + bb!.height).toBeGreaterThanOrEqual(tb!.y + tb!.height - 2);
  expect(bb!.x).toBeLessThanOrEqual(tb!.x + 2);
  expect(bb!.x + bb!.width).toBeGreaterThanOrEqual(tb!.x + tb!.width - 2);
}

async function seriousViolations(page: Page): Promise<string[]> {
  const a11y = await new AxeBuilder({ page }).analyze();
  return a11y.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.help}`);
}

test.describe('编辑态块首胶囊与块菜单（M93-01）', () => {
  test('悬停块只显示胶囊不高亮，点按胶囊打开块菜单才浅底高亮；移出与滚动后隐藏', async ({ page }) => {
    const errors = trackErrors(page);
    await openEditor(page, '块首胶囊');
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('# 标题块');
    await page.keyboard.press('Enter');
    await page.keyboard.type('段落块');
    await expect(pm.locator('h1')).toHaveText('标题块');
    await expect(pm.locator(':scope > p')).toHaveText('段落块');

    await pm.locator(':scope > p').hover();
    await expect(capsule(page)).toBeVisible();
    await expect(capsule(page)).toHaveAttribute('aria-label', DOCS_COPY.docsBlockHandleDrag);
    await expect(capsule(page)).toHaveAttribute('aria-haspopup', 'menu');
    await expect(capsule(page).locator('.docs-block-handle-type')).toHaveText('T');
    await expect(capsule(page).locator('.docs-block-handle-dots svg')).toBeVisible();
    const bg = page.locator('.docs-block-active-bg');
    // 悬停不高亮当前块
    await expect(bg).toHaveCount(0);

    await pm.locator('h1').hover();
    await expect(capsule(page).locator('.docs-block-handle-type')).toHaveText('H1');
    await expect(bg).toHaveCount(0);

    // 点按胶囊打开块菜单才浅底高亮当前块；关闭菜单撤掉高亮
    await capsule(page).click();
    await expect(blockMenu(page)).toBeVisible();
    await expectActiveBg(page, pm.locator('h1'));
    await page.keyboard.press('Escape');
    await expect(blockMenu(page)).toHaveCount(0);
    await expect(bg).toHaveCount(0);

    // 移出正文后隐藏并撤掉高亮
    await page.mouse.move(8, 600);
    await expect(handle(page)).toHaveCount(0, { timeout: 2000 });
    await expect(bg).toHaveCount(0);

    // 长文滚动后隐藏
    await page.getByRole('button', { name: DOCS_COPY.docsSourceMode, exact: true }).click();
    const cm = page.locator('.cm-content');
    await expect(cm).toBeVisible();
    await cm.click();
    await page.keyboard.press('Meta+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.insertText(
      Array.from({ length: 40 }, (_, i) => `第 ${i + 1} 段长文，用于滚动隐藏胶囊。`).join('\n\n'),
    );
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

  test('点胶囊打开块菜单：11 项类型网格、切标题并保存；键盘 Enter / Esc / 外点关闭', async ({ page }) => {
    await openEditor(page, '块菜单类型');
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('目标段落');
    await openBlockMenu(page, pm.locator(':scope > p').first());

    const menu = blockMenu(page);
    await expect(menu.getByRole('menuitemradio')).toHaveCount(BLOCK_PALETTE.length);
    for (const item of BLOCK_PALETTE) {
      await expect(menu.getByRole('menuitemradio', { name: item.label, exact: true })).toBeVisible();
    }
    await expect(
      menu.getByRole('menuitemradio', { name: DOCS_COPY.docsToolbarParagraph, exact: true }),
    ).toHaveAttribute('aria-checked', 'true');
    // 非列表块「缩进」不可用
    await expect(menu.getByRole('menuitem', { name: DOCS_COPY.docsBlockIndentMenu, exact: true })).toBeDisabled();
    // 菜单项未遮挡、无 serious 无障碍问题
    expect(await seriousViolations(page)).toEqual([]);

    await pickBlockType(page, DOCS_COPY.docsSlashHeading2);
    await expect(pm.locator('h2')).toHaveText('目标段落');
    await expect(capsule(page).locator('.docs-block-handle-type')).toHaveText('H2');

    // 键盘：打开菜单后首项（正文）聚焦，↓ 到一级标题后 Enter
    await capsule(page).click();
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitemradio', { name: DOCS_COPY.docsSlashHeading2, exact: true })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(menu).toHaveCount(0);
    await expect(pm.locator('h1')).toHaveText('目标段落');

    // Esc 只关菜单不退出编辑，焦点回到正文
    await capsule(page).click();
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(1);
    await expect(pm).toBeFocused();

    // 点击外部关闭
    await capsule(page).click();
    await expect(menu).toBeVisible();
    await page.locator('.docs-editor-title').click();
    await expect(menu).toHaveCount(0);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(1);

    await pm.click();
    await page.waitForTimeout(700);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await expect(page.locator('.docs-paper .docs-heading[data-depth="1"]')).toHaveText('目标段落');
  });

  test('块菜单类型互转：正文→有序→无序→任务→引用→代码块→正文', async ({ page }) => {
    await openEditor(page, '块类型互转');
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('甲段');

    await openBlockMenu(page, pm.locator(':scope > p').first());
    await pickBlockType(page, DOCS_COPY.docsSlashOrderedList);
    await expect(pm.locator('ol > li')).toHaveCount(1);
    await expect(pm.locator('ol > li')).toContainText('甲段');
    await expect(capsule(page).locator('.docs-block-handle-type svg')).toBeVisible();

    await openBlockMenu(page, pm.locator('ol > li').first());
    await pickBlockType(page, DOCS_COPY.docsSlashBulletList);
    await expect(pm.locator('ul > li')).toHaveCount(1);
    await expect(pm.locator('li[data-item-type="task"]')).toHaveCount(0);

    await openBlockMenu(page, pm.locator('ul > li').first());
    await pickBlockType(page, DOCS_COPY.docsTaskList);
    await expect(pm.locator('li[data-item-type="task"]')).toHaveCount(1);
    await expect(pm.locator('ul > li')).toContainText('甲段');

    await openBlockMenu(page, pm.locator('li[data-item-type="task"]').first());
    await pickBlockType(page, DOCS_COPY.docsSlashQuote);
    await expect(pm.locator('blockquote p')).toHaveText('甲段');
    await expect(pm.locator('ul, ol')).toHaveCount(0);

    await openBlockMenu(page, pm.locator('blockquote p').first());
    await pickBlockType(page, DOCS_COPY.docsSlashCodeBlock);
    await expect(pm.locator('.docs-code pre code')).toContainText('甲段');
    await expect(pm.locator('blockquote')).toHaveCount(0);

    await openBlockMenu(page, pm.locator('.docs-code').first());
    await pickBlockType(page, DOCS_COPY.docsToolbarParagraph);
    await expect(pm.locator(':scope > p')).toHaveText('甲段');
    await expect(pm.locator('blockquote, .docs-code, ul, ol')).toHaveCount(0);
  });

  test('块菜单：在下方添加子菜单、复制 / 剪切 / 删除与撤销、键盘上移 / 下移', async ({ page }) => {
    await openEditor(page, '块菜单操作');
    const pm = page.locator('.ProseMirror');
    await typeThreeBlocks(page);
    const menu = blockMenu(page);

    // 在下方添加 → 三级标题
    await openBlockMenu(page, pm.locator(':scope > p').nth(1));
    await menu.getByRole('menuitem', { name: DOCS_COPY.docsBlockInsertBelow, exact: true }).click();
    const insertSub = page.getByRole('menu', { name: DOCS_COPY.docsBlockInsertBelow });
    await expect(insertSub).toBeVisible();
    await insertSub.getByRole('menuitem', { name: DOCS_COPY.docsSlashHeading3, exact: true }).click();
    await expect(menu).toHaveCount(0);
    await expect(pm.locator('h3')).toHaveCount(1);
    await page.keyboard.type('新标题');
    await expect(pm.locator(':scope > p, :scope > h3')).toHaveText(['第一块', '第二块', '新标题', '第三块']);

    // 键盘 End 聚焦末尾「下移」并 Enter：第一块下移
    await openBlockMenu(page, pm.locator(':scope > p').first());
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await expect(menu).toHaveCount(0);
    await expect(pm.locator(':scope > p, :scope > h3')).toHaveText(['第二块', '第一块', '新标题', '第三块']);

    // 上移：第一块回到原位
    await openBlockMenu(page, pm.locator(':scope > p').filter({ hasText: '第一块' }));
    await menu.getByRole('menuitem', { name: DOCS_COPY.docsBlockMoveUp, exact: true }).click();
    await expect(pm.locator(':scope > p, :scope > h3')).toHaveText(['第一块', '第二块', '新标题', '第三块']);

    // 复制：剪贴板写入该块 Markdown，块不消失
    await openBlockMenu(page, pm.locator(':scope > p').filter({ hasText: '第二块' }));
    await menu.getByRole('menuitem', { name: DOCS_COPY.docsBlockCopy, exact: true }).click();
    await expect(menu).toHaveCount(0);
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('第二块');
    await expect(pm.locator(':scope > p, :scope > h3')).toHaveText(['第一块', '第二块', '新标题', '第三块']);

    // 剪切：复制后删除块，⌘Z 一步恢复
    await openBlockMenu(page, pm.locator(':scope > p').filter({ hasText: '第二块' }));
    await menu.getByRole('menuitem', { name: DOCS_COPY.docsBlockCut, exact: true }).click();
    await expect(pm.locator(':scope > p, :scope > h3')).toHaveText(['第一块', '新标题', '第三块']);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('第二块');
    await page.keyboard.press('Meta+z');
    await expect(pm.locator(':scope > p, :scope > h3')).toHaveText(['第一块', '第二块', '新标题', '第三块']);

    // 删除块，⌘Z 一步恢复
    await openBlockMenu(page, pm.locator('h3').first());
    await menu.getByRole('menuitem', { name: DOCS_COPY.docsDelete, exact: true }).click();
    await expect(pm.locator(':scope > p')).toHaveText(['第一块', '第二块', '第三块']);
    await page.keyboard.press('Meta+z');
    await expect(pm.locator(':scope > p, :scope > h3')).toHaveText(['第一块', '第二块', '新标题', '第三块']);
  });

  test('块菜单「缩进」子菜单：列表项增加缩进与减少缩进', async ({ page }) => {
    await openEditor(page, '块缩进');
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('- 甲');
    await page.keyboard.press('Enter');
    await page.keyboard.type('乙');
    await page.keyboard.press('Enter');
    await page.keyboard.type('丙');
    await expect(pm.locator('ul > li')).toHaveCount(3);
    // 光标放在第二项「乙」上
    await pm.locator('ul > li').nth(1).click();

    await openBlockMenu(page, pm.locator('ul').first());
    await blockMenu(page).getByRole('menuitem', { name: DOCS_COPY.docsBlockIndentMenu, exact: true }).click();
    const indentMenu = page.getByRole('menu', { name: DOCS_COPY.docsBlockIndentMenu });
    await expect(indentMenu).toBeVisible();
    await indentMenu.getByRole('menuitem', { name: DOCS_COPY.docsIndent, exact: true }).click();
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(pm.locator('ul > li > ul > li')).toHaveText(['乙']);

    // 再次打开：光标仍在乙（嵌套项）→ 减少缩进回到顶层
    await openBlockMenu(page, pm.locator('ul').first());
    await blockMenu(page).getByRole('menuitem', { name: DOCS_COPY.docsBlockIndentMenu, exact: true }).click();
    await expect(indentMenu).toBeVisible();
    await indentMenu.getByRole('menuitem', { name: DOCS_COPY.docsOutdent, exact: true }).click();
    await expect(pm.locator('ul > li')).toHaveCount(3);
    await expect(pm.locator('ul > li > ul')).toHaveCount(0);
  });

  test('拖拽胶囊重排显示落点线、自动保存与一步 ⌘Z 撤销', async ({ page }) => {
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

  test('Esc 取消拖拽不改顺序', async ({ page }) => {
    await openEditor(page, '取消拖拽');
    const pm = page.locator('.ProseMirror');
    await typeThreeBlocks(page);
    const firstBox = await pm.locator(':scope > p').first().boundingBox();
    expect(firstBox).not.toBeNull();
    await pm.locator(':scope > p').nth(1).hover();
    await dragGripToY(page, firstBox!.y + 2);
    await expect(page.locator('.docs-block-drop-line')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.docs-block-drop-line')).toHaveCount(0);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(1);
    await expect(pm.locator(':scope > p')).toHaveText(['第一块', '第二块', '第三块']);
    await page.mouse.up();
  });

  test('390 窄屏胶囊、块菜单与内联子菜单可用，无横向溢出与 axe 0 serious', async ({ page }) => {
    await openEditor(page, '窄屏块菜单');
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

    await capsule(page).click();
    const menu = blockMenu(page);
    await expect(menu).toBeVisible();
    const mb = await menu.boundingBox();
    expect(mb).not.toBeNull();
    expect(mb!.x).toBeGreaterThanOrEqual(0);
    expect(mb!.x + mb!.width).toBeLessThanOrEqual(390);
    expect(await seriousViolations(page)).toEqual([]);

    // 窄屏子菜单内联展开：在下方添加 → 无序列表
    await menu.getByRole('menuitem', { name: DOCS_COPY.docsBlockInsertBelow, exact: true }).click();
    const insertSub = page.getByRole('menu', { name: DOCS_COPY.docsBlockInsertBelow });
    await expect(insertSub).toBeVisible();
    await expect(insertSub).toHaveClass(/is-inline/);
    const sb = await insertSub.boundingBox();
    expect(sb).not.toBeNull();
    expect(sb!.x).toBeGreaterThanOrEqual(0);
    expect(sb!.x + sb!.width).toBeLessThanOrEqual(390);
    expect(await seriousViolations(page)).toEqual([]);
    await insertSub.getByRole('menuitem', { name: DOCS_COPY.docsSlashBulletList, exact: true }).click();
    await expect(menu).toHaveCount(0);
    await expect(pm.locator(':scope > p, :scope > ul')).toHaveCount(4);
    await page.keyboard.type('新块');
    await expect(pm.locator(':scope > ul')).toHaveText('新块');
    await expect(pm.locator(':scope > p, :scope > ul')).toHaveText(['第一块', '第二块', '第三块', '新块']);

    await openBlockMenu(page, pm.locator(':scope > ul').last());
    await blockMenu(page).getByRole('menuitem', { name: DOCS_COPY.docsBlockMoveUp, exact: true }).click();
    await expect(pm.locator(':scope > p, :scope > ul')).toHaveText(['第一块', '第二块', '新块', '第三块']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});

test.describe('选区浮条样式菜单（M93-01）', () => {
  test('类型图标触发 + 11 项样式下拉切无序 / 任务 / 引用，行内 B 显示激活态', async ({ page }) => {
    await openEditor(page, '选区浮条');
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('样式文字');
    await page.keyboard.press('Shift+Home');
    const bar = page.locator('.docs-selection-toolbar');
    await expect(bar).toBeVisible();
    const style = bar.locator('.docs-sel-style');
    await expect(style).toHaveAccessibleName(DOCS_COPY.docsToolbarStyleButton(DOCS_COPY.docsToolbarParagraph));
    await expect(style.locator('.docs-type-glyph')).toHaveText('T');
    // 行内格式顺序对齐飞书：B / S / I / U / 链接 / </> / 颜色 / 清除格式（M104-01）
    const buttons = await bar
      .locator('.docs-sel-btn')
      .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
    expect(buttons).toEqual([
      DOCS_COPY.docsAlignButtonLabel,
      DOCS_COPY.docsBold,
      DOCS_COPY.docsStrike,
      DOCS_COPY.docsItalic,
      DOCS_COPY.docsUnderline,
      DOCS_COPY.docsInsertLink,
      DOCS_COPY.docsInlineCode,
      DOCS_COPY.docsColorButtonLabel,
      DOCS_COPY.docsClearFormat,
    ]);

    // 样式菜单：11 项带文案，当前项勾选
    await style.click();
    const menu = page.locator('.docs-sel-menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitemradio')).toHaveCount(BLOCK_PALETTE.length);
    for (const item of BLOCK_PALETTE) {
      await expect(menu.getByRole('menuitemradio', { name: item.label, exact: true })).toBeVisible();
    }
    await expect(
      menu.getByRole('menuitemradio', { name: DOCS_COPY.docsToolbarParagraph, exact: true }),
    ).toHaveAttribute('aria-checked', 'true');
    await menu.getByRole('menuitemradio', { name: DOCS_COPY.docsSlashBulletList, exact: true }).click();
    await expect(pm.locator('ul > li')).toHaveText('样式文字');
    await expect(bar).toBeVisible();
    await expect(style).toHaveAccessibleName(DOCS_COPY.docsToolbarStyleButton(DOCS_COPY.docsSlashBulletList));
    await expect(style.locator('.docs-type-glyph svg')).toBeVisible();

    // 无序 → 任务
    await pm.locator('ul > li').click();
    await page.keyboard.press('Shift+Home');
    await expect(bar).toBeVisible();
    await style.click();
    await menu.getByRole('menuitemradio', { name: DOCS_COPY.docsTaskList, exact: true }).click();
    await expect(pm.locator('li[data-item-type="task"]')).toHaveCount(1);

    // 任务 → 引用
    await pm.locator('li[data-item-type="task"]').locator('p').first().click();
    await page.keyboard.press('Shift+Home');
    await expect(bar).toBeVisible();
    await style.click();
    await menu.getByRole('menuitemradio', { name: DOCS_COPY.docsSlashQuote, exact: true }).click();
    await expect(pm.locator('blockquote p')).toHaveText('样式文字');
    await expect(pm.locator('ul, li[data-item-type="task"]')).toHaveCount(0);

    // 行内加粗：点击后选区保留并进入激活态
    await pm.locator('blockquote p').click();
    await page.keyboard.press('Shift+Home');
    await expect(bar).toBeVisible();
    const bold = bar.getByRole('button', { name: DOCS_COPY.docsBold, exact: true });
    await expect(bold).toHaveAttribute('aria-pressed', 'false');
    await bold.click();
    await expect(pm.locator('blockquote strong')).toHaveText('样式文字');
    await expect(bold).toHaveAttribute('aria-pressed', 'true');
    await expect(bold).toHaveClass(/is-active/);

    expect(await seriousViolations(page)).toEqual([]);
  });
});
