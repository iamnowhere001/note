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

async function enterEditByKey(page: Page): Promise<void> {
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await page.keyboard.press('e');
  await expect(page.locator('[data-docs-editor]')).toBeVisible();
}

test.describe('文档编辑器（M68-02）', () => {
  test('阅读态按 E 进入编辑，所见即所得输入自动保存，退出后刷新仍在', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await openNewDoc(page, '编辑器');

    await enterEditByKey(page);
    const editor = page.locator('[data-docs-editor]');
    await expect(editor).toHaveAttribute('data-mode', 'wysiwyg');
    await expect(page.locator('.ProseMirror')).toBeVisible();

    await page.locator('.ProseMirror').click();
    await page.keyboard.type('第一段内容');
    await page.waitForTimeout(700);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await expect(page.locator('.docs-paper')).toContainText('第一段内容');

    await page.reload();
    await expect(page.locator('.docs-paper')).toContainText('第一段内容');

    // 标题编辑自动保存
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    const titleInput = page.locator('.docs-editor-title');
    await titleInput.fill('编辑器标题');
    await page.waitForTimeout(700);
    await page.keyboard.press('Meta+Enter');
    await expect(page.getByRole('heading', { name: '编辑器标题' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('源码模式切换保留内容并自动保存；所见即所得查找替换生效', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '源码与查找');
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    const editor = page.locator('[data-docs-editor]');
    await expect(editor).toHaveAttribute('data-mode', 'wysiwyg');
    await page.locator('.ProseMirror').click();
    await page.keyboard.type('旧词 与 旧词');

    // 查找替换
    await page.keyboard.press('Meta+f');
    const bar = page.locator('.docs-find-bar');
    await expect(bar).toBeVisible();
    await bar.getByRole('textbox', { name: DOCS_COPY.docsFindPlaceholder }).fill('旧词');
    await expect(bar.locator('.docs-find-count')).toContainText('1/2');
    await bar.getByRole('button', { name: DOCS_COPY.docsFindNext }).click();
    await expect(bar.locator('.docs-find-count')).toContainText('2/2');
    await bar.getByRole('button', { name: DOCS_COPY.docsReplaceOne }).click();
    await bar.getByRole('textbox', { name: DOCS_COPY.docsReplacePlaceholder }).fill('新词');
    await bar.getByRole('button', { name: DOCS_COPY.docsReplaceAll }).click();
    await expect(bar.getByText(DOCS_COPY.docsFindReplaced(2))).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(bar).toHaveCount(0);

    // 切源码模式，追加内容
    await page.getByRole('button', { name: DOCS_COPY.docsSourceMode, exact: true }).click();
    await expect(editor).toHaveAttribute('data-mode', 'source');
    const cm = page.locator('.cm-content');
    await expect(cm).toBeVisible();
    await expect(cm).toContainText('新词');
    await cm.click();
    await page.keyboard.press('Meta+End');
    await page.keyboard.type('\n\n第二行');
    await page.waitForTimeout(700);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('.docs-paper')).toContainText('第二行');
  });

  test('斜杠菜单插入标题，选区工具条可加粗', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '菜单');
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('/');
    const menu = page.getByRole('listbox', { name: DOCS_COPY.docsSlashMenuLabel });
    await expect(menu).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(menu).toHaveCount(0);
    await page.keyboard.type('大标题');
    await expect(pm.locator('h1')).toContainText('大标题');

    await page.keyboard.press('Enter');
    await page.keyboard.type('强调文字');
    await page.keyboard.press('Shift+Home');
    const toolbar = page.getByRole('toolbar', { name: DOCS_COPY.docsEditorToolbarLabel }).last();
    await expect(toolbar).toBeVisible();
    await toolbar.getByRole('button', { name: DOCS_COPY.docsBold }).click();
    await expect(pm.locator('strong', { hasText: '强调文字' })).toHaveCount(1);
    await page.waitForTimeout(700);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('.docs-paper strong', { hasText: '强调文字' })).toHaveCount(1);
  });

  test('编辑态常驻格式工具条：段落样式下拉切标题、块按钮激活态与保存后渲染', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '常驻工具条');
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    const pm = page.locator('.ProseMirror');
    const toolbar = page.locator('.docs-editor-toolbar');
    const style = toolbar.getByLabel(DOCS_COPY.docsToolbarStyleLabel, { exact: true });
    await expect(toolbar).toBeVisible();
    await expect(style).toHaveValue('paragraph');

    // 段落样式下拉：正文 → 二级标题
    await pm.click();
    await style.selectOption('h2');
    await page.keyboard.type('二级标题');
    await expect(pm.locator('h2')).toContainText('二级标题');
    await expect(style).toHaveValue('h2');
    await page.keyboard.press('Enter');

    // 无序列表按钮：插入并显示激活态
    const bullet = toolbar.getByRole('button', { name: DOCS_COPY.docsSlashBulletList, exact: true });
    await expect(bullet).toHaveAttribute('aria-pressed', 'false');
    await bullet.click();
    await page.keyboard.type('列表项');
    await expect(pm.locator('ul')).toContainText('列表项');
    await expect(bullet).toHaveAttribute('aria-pressed', 'true');
    await expect(style).toHaveValue('bullet');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');

    // 引用按钮 → 引用块激活
    const quote = toolbar.getByRole('button', { name: DOCS_COPY.docsSlashQuote, exact: true });
    await quote.click();
    await page.keyboard.type('引用段落');
    await expect(pm.locator('blockquote')).toContainText('引用段落');
    await expect(quote).toHaveAttribute('aria-pressed', 'true');
    await expect(style).toHaveValue('quote');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');

    // 分割线 + 代码块
    await toolbar.getByRole('button', { name: DOCS_COPY.docsSlashHr, exact: true }).click();
    await toolbar.getByRole('button', { name: DOCS_COPY.docsSlashCodeBlock, exact: true }).click();
    await page.keyboard.type('const a = 1');
    await expect(pm.locator('pre')).toContainText('const a = 1');
    await expect(style).toHaveValue('code');

    // 退出并保存：渲染层保留结构与分割线
    await page.waitForTimeout(700);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    const paper = page.locator('.docs-paper');
    // 阅读器标题按层级降一级渲染（h2 → h3，带 data-depth）
    await expect(paper.locator('.docs-heading[data-depth="2"]')).toContainText('二级标题');
    await expect(paper.locator('ul')).toContainText('列表项');
    await expect(paper.locator('blockquote')).toContainText('引用段落');
    await expect(paper.locator('hr')).toHaveCount(1);
    await expect(paper.locator('pre')).toContainText('const a = 1');
  });

  test('语雀式编辑面板：工具栏在标题上方，撤销重做、删除线、任务清单与缩进可用', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '面板功能');
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    const pm = page.locator('.ProseMirror');
    const toolbar = page.locator('.docs-editor-toolbar');
    const toolbarBox = await toolbar.boundingBox();
    const titleBox = await page.locator('.docs-editor-title').boundingBox();
    expect((toolbarBox?.y ?? 0) < (titleBox?.y ?? 0)).toBe(true);

    await pm.click();
    await page.keyboard.type('划掉这段');
    await page.keyboard.press('Shift+Home');
    const strike = toolbar.getByRole('button', { name: DOCS_COPY.docsStrike, exact: true });
    await strike.click();
    await expect(pm.locator('del')).toContainText('划掉这段');
    await expect(strike).toHaveAttribute('aria-pressed', 'true');

    const undo = toolbar.getByRole('button', { name: DOCS_COPY.docsUndoEdit, exact: true });
    const redo = toolbar.getByRole('button', { name: DOCS_COPY.docsRedoEdit, exact: true });
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect(pm.locator('del')).toHaveCount(0);
    await redo.click();
    await expect(pm.locator('del')).toHaveCount(1);

    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await toolbar.getByRole('button', { name: DOCS_COPY.docsTaskList, exact: true }).click();
    await page.keyboard.type('待办甲');
    await page.keyboard.press('Enter');
    await page.keyboard.type('待办乙');
    const taskItems = pm.locator('li[data-item-type="task"]');
    await expect(taskItems).toHaveCount(2);
    const boxes = pm.locator('input.milkdown-task-checkbox');
    await expect(boxes).toHaveCount(2);
    await boxes.first().click();
    await expect(taskItems.first()).toHaveAttribute('data-checked', 'true');

    await taskItems.nth(1).locator('p').click();
    await page.keyboard.press('End');
    await toolbar.getByRole('button', { name: DOCS_COPY.docsIndent, exact: true }).click();
    await expect(pm.locator('li[data-item-type="task"] ul li[data-item-type="task"]')).toHaveCount(1);
    await toolbar.getByRole('button', { name: DOCS_COPY.docsOutdent, exact: true }).click();
    await expect(pm.locator('li[data-item-type="task"] ul li[data-item-type="task"]')).toHaveCount(0);

    await page.waitForTimeout(700);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    const paper = page.locator('.docs-paper');
    await expect(paper.locator('del')).toContainText('划掉这段');
    await expect(paper.locator('.docs-task-item')).toHaveCount(2);
    await expect(paper.locator('.docs-task-item input').first()).toBeChecked();
  });

  test('标题输入框粘贴带格式的剪贴板文本只写入标题、不落进正文，标题内容可复制', async ({ page, context }) => {
    const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await waitReady(page);
    await openNewDoc(page, '标题粘贴');
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    const titleInput = page.locator('.docs-editor-title');
    const pm = page.locator('.ProseMirror');

    // 复制自网页/其他应用的富文本同时带 text/html 与 text/plain
    await page.evaluate(async () => {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/plain': new Blob(['生活黑客'], { type: 'text/plain' }),
          'text/html': new Blob(['<p><strong>生活黑客</strong></p>'], { type: 'text/html' }),
        }),
      ]);
    });

    await titleInput.click();
    await page.keyboard.press(`${mod}+v`);
    await expect(titleInput).toHaveValue('生活黑客');
    await expect(titleInput).toBeFocused();
    await expect(pm).toHaveText('');

    await titleInput.press(`${mod}+a`);
    await titleInput.press(`${mod}+c`);
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe('生活黑客');

    // 正文粘贴富文本仍走编辑器转换，不被标题修复误伤
    await page.evaluate(async () => {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/plain': new Blob(['正文段落'], { type: 'text/plain' }),
          'text/html': new Blob(['<p><em>正文段落</em></p>'], { type: 'text/html' }),
        }),
      ]);
    });
    await pm.click();
    await page.keyboard.press(`${mod}+v`);
    await expect(pm.locator('em')).toContainText('正文段落');
    await expect(titleInput).toHaveValue('生活黑客');

    await page.waitForTimeout(700);
    await page.keyboard.press(`${mod}+Enter`);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: '生活黑客' })).toBeVisible();
  });

  test('编辑面板插入表格：正文生成 3×3 表格，保存后阅读态渲染为可横向滚动表格', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '表格插入');
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    const pm = page.locator('.ProseMirror');
    const toolbar = page.locator('.docs-editor-toolbar');
    await pm.click();
    await toolbar.getByRole('button', { name: DOCS_COPY.docsInsertTable, exact: true }).click();
    await expect(pm.locator('table')).toHaveCount(1);
    await expect(pm.locator('th')).toHaveCount(3);
    await expect(pm.locator('td')).toHaveCount(6);
    await page.waitForTimeout(700);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await expect(page.locator('.docs-paper .docs-table')).toHaveCount(1);
    await expect(page.locator('.docs-paper .docs-table th')).toHaveCount(3);
  });
});
