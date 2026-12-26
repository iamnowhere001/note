import AxeBuilder from '@axe-core/playwright';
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

  test('编辑态无吸顶格式工具条：选区浮条样式下拉切 H2，块命令走斜杠菜单', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '上下文工具');
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    const pm = page.locator('.ProseMirror');
    await expect(page.locator('.docs-editor-toolbar')).toHaveCount(0);
    // 编辑态顶栏始终可见完成编辑 / 模式切换 / 查找 / 更多
    const top = page.locator('.docs-toolbar');
    await expect(top.getByRole('button', { name: DOCS_COPY.docsFinishEdit, exact: true })).toBeVisible();
    await expect(top.getByRole('button', { name: DOCS_COPY.docsSourceMode, exact: true })).toBeVisible();
    await expect(top.getByRole('button', { name: DOCS_COPY.docsFindPlaceholder, exact: true })).toBeVisible();
    await expect(top.getByRole('button', { name: DOCS_COPY.docsMoreMenu, exact: true })).toBeVisible();

    // 选区浮条文本样式下拉：段落 → 二级标题
    await pm.click();
    await page.keyboard.type('二级标题');
    await page.keyboard.press('Shift+Home');
    const selBar = page.locator('.docs-selection-toolbar');
    await expect(selBar).toBeVisible();
    const style = selBar.getByRole('button', { name: /段落样式/ });
    await expect(style).toHaveAccessibleName(DOCS_COPY.docsToolbarStyleButton(DOCS_COPY.docsToolbarParagraph));
    await style.click();
    const styleMenu = page.locator('.docs-sel-menu');
    await expect(styleMenu).toBeVisible();
    await styleMenu
      .getByRole('menuitemradio', { name: DOCS_COPY.docsSlashHeading2, exact: true })
      .click();
    await expect(pm.locator('h2')).toHaveText('二级标题');
    await expect(style).toHaveAccessibleName(DOCS_COPY.docsToolbarStyleButton(DOCS_COPY.docsSlashHeading2));

    // 样式菜单打开时 Esc 只关菜单，不退出编辑；点浮条外收起浮条（选区保持）
    await pm.locator('h2').click();
    await page.keyboard.press('End');
    await page.keyboard.press('Shift+Home');
    await expect(selBar).toBeVisible();
    await style.click();
    await expect(styleMenu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(styleMenu).toHaveCount(0);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(1);
    await expect(page.locator('.ProseMirror h2')).toHaveText('二级标题');
    await style.click();
    await expect(styleMenu).toBeVisible();
    await page.locator('.docs-editor-title').click();
    await expect(styleMenu).toHaveCount(0);
    await expect(selBar).toHaveCount(0);
    await pm.click();
    await page.keyboard.press('Meta+a');

    // 块命令走斜杠菜单：无序列表 / 引用 / 分割线 / 代码块
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('/无序');
    const menu = page.locator('.docs-slash-menu');
    await menu.getByRole('option', { name: DOCS_COPY.docsSlashBulletList }).click();
    await page.keyboard.type('列表项');
    await expect(pm.locator('ul')).toContainText('列表项');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('/引用');
    await menu.getByRole('option', { name: DOCS_COPY.docsSlashQuote, exact: true }).click();
    await page.keyboard.type('引用段落');
    await expect(pm.locator('blockquote')).toContainText('引用段落');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('/分割');
    await menu.getByRole('option', { name: DOCS_COPY.docsSlashHr }).click();
    await page.keyboard.press('Enter');
    await page.keyboard.type('/代码');
    await menu.getByRole('option', { name: DOCS_COPY.docsSlashCodeBlock }).click();
    await page.keyboard.type('const a = 1');
    await expect(pm.locator('pre')).toContainText('const a = 1');

    await page.waitForTimeout(700);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    const paper = page.locator('.docs-paper');
    await expect(paper.locator('.docs-heading[data-depth="2"]')).toContainText('二级标题');
    await expect(paper.locator('ul')).toContainText('列表项');
    await expect(paper.locator('blockquote')).toContainText('引用段落');
    await expect(paper.locator('hr')).toHaveCount(1);
    await expect(paper.locator('pre')).toContainText('const a = 1');
  });

  test('撤销重做、删除线、任务清单、缩进与顶栏查找可达（无吸顶工具条）', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '顶栏与快捷键');
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    const pm = page.locator('.ProseMirror');
    await expect(page.locator('.docs-editor-toolbar')).toHaveCount(0);
    await expect(page.locator('.docs-toolbar-actions-edit')).toBeVisible();

    // 选区浮条删除线 + ⌘Z / ⌘⇧Z 撤销重做
    await pm.click();
    await page.keyboard.type('划掉这段');
    await page.keyboard.press('Shift+Home');
    const selBar = page.locator('.docs-selection-toolbar');
    await selBar.getByRole('button', { name: DOCS_COPY.docsStrike, exact: true }).click();
    await expect(pm.locator('del')).toContainText('划掉这段');
    await page.keyboard.press('Meta+z');
    await expect(pm.locator('del')).toHaveCount(0);
    await page.keyboard.press('Meta+Shift+z');
    await expect(pm.locator('del')).toHaveCount(1);

    // 斜杠菜单插入任务清单
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.keyboard.type('/任务');
    const menu = page.locator('.docs-slash-menu');
    await menu.getByRole('option', { name: DOCS_COPY.docsTaskList }).click();
    await page.keyboard.type('待办甲');
    await page.keyboard.press('Enter');
    await page.keyboard.type('待办乙');
    const taskItems = pm.locator('li[data-item-type="task"]');
    await expect(taskItems).toHaveCount(2);
    const boxes = pm.locator('input.milkdown-task-checkbox');
    await expect(boxes).toHaveCount(2);
    await boxes.first().click();
    await expect(taskItems.first()).toHaveAttribute('data-checked', 'true');

    // Tab / Shift+Tab 缩进反缩进；IME 组合输入中 Tab 不触发
    await taskItems.nth(1).locator('p').click();
    await page.keyboard.press('End');
    await expect(pm.locator('li[data-item-type="task"] ul li[data-item-type="task"]')).toHaveCount(0);
    await pm.evaluate((el) => {
      el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    });
    await page.keyboard.press('Tab');
    await expect(pm.locator('li[data-item-type="task"] ul li[data-item-type="task"]')).toHaveCount(0);
    await pm.evaluate((el) => {
      el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    });
    await page.waitForTimeout(120);
    await page.keyboard.press('Tab');
    await expect(pm.locator('li[data-item-type="task"] ul li[data-item-type="task"]')).toHaveCount(1);
    await page.keyboard.press('Shift+Tab');
    await expect(pm.locator('li[data-item-type="task"] ul li[data-item-type="task"]')).toHaveCount(0);

    // 顶栏查找与更多菜单可用
    await page.locator('.docs-toolbar').getByRole('button', { name: DOCS_COPY.docsFindPlaceholder, exact: true }).click();
    await expect(page.locator('.docs-find-bar')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.locator('.docs-toolbar').getByRole('button', { name: DOCS_COPY.docsMoreMenu, exact: true }).click();
    const more = page.getByRole('menu', { name: DOCS_COPY.docsMoreMenu });
    for (const label of [
      DOCS_COPY.docsFocusMode,
      DOCS_COPY.docsTypewriter,
      DOCS_COPY.docsShortcuts,
      DOCS_COPY.docsTreeCopyLink,
      DOCS_COPY.docsTreeMove,
      DOCS_COPY.docsHistoryTitle,
      DOCS_COPY.docsDelete,
    ]) {
      await expect(more.locator('.docs-menu-item').filter({ hasText: label }).first()).toBeVisible();
    }
    await page.keyboard.press('Escape');

    await page.waitForTimeout(700);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    const paper = page.locator('.docs-paper');
    await expect(paper.locator('del')).toContainText('划掉这段');
    await expect(paper.locator('.docs-task-item')).toHaveCount(2);
    await expect(paper.locator('.docs-task-item input').first()).toBeChecked();
  });

  test('编辑态顶栏与选区浮条在 1440 / 390 没有 serious / critical 无障碍违规', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '无障碍');
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('选区文字');
    await page.keyboard.press('Shift+Home');
    await expect(page.locator('.docs-selection-toolbar')).toBeVisible();
    const scan = async () => {
      const result = await new AxeBuilder({ page }).analyze();
      const bad = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      return bad.map((v) => `${v.id}: ${v.help}`);
    };
    expect(await scan()).toEqual([]);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    expect(await scan()).toEqual([]);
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

  test('斜杠菜单插入表格：正文生成 3×3 表格，保存后阅读态渲染为可横向滚动表格', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '表格插入');
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('/表格');
    await page.locator('.docs-slash-menu').getByRole('option', { name: DOCS_COPY.docsSlashTable }).click();
    await expect(pm.locator('table')).toHaveCount(1);
    await expect(pm.locator('th')).toHaveCount(3);
    await expect(pm.locator('td')).toHaveCount(6);
    await page.waitForTimeout(700);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await expect(page.locator('.docs-paper .docs-table')).toHaveCount(1);
    await expect(page.locator('.docs-paper .docs-table th')).toHaveCount(3);
  });

  test('紧贴中文标点的加粗 Markdown 在编辑器解析为加粗，回写保留原写法并在阅读态生效', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '标点加粗');
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    const editor = page.locator('[data-docs-editor]');
    await expect(editor).toHaveAttribute('data-mode', 'wysiwyg');
    await expect(page.locator('.ProseMirror')).toBeVisible();
    await page.getByRole('button', { name: DOCS_COPY.docsSourceMode, exact: true }).click();
    await expect(editor).toHaveAttribute('data-mode', 'source');
    const cm = page.locator('.cm-content');
    await expect(cm).toBeVisible();
    await cm.click();
    const sentence = '**真正的君子，不是秩序的服从者，而是秩序的输出者。**先修炼自己的德行';
    await page.keyboard.type(sentence);
    await page.waitForTimeout(700);

    await page.getByRole('button', { name: DOCS_COPY.docsWysiwygMode, exact: true }).click();
    await expect(editor).toHaveAttribute('data-mode', 'wysiwyg');
    const strong = page.locator('.ProseMirror strong');
    await expect(strong).toHaveCount(1);
    await expect(strong).toContainText('而是秩序的输出者。');

    await page.getByRole('button', { name: DOCS_COPY.docsSourceMode, exact: true }).click();
    await expect(editor).toHaveAttribute('data-mode', 'source');
    await expect(page.locator('.cm-content')).toContainText(sentence);

    await page.getByRole('button', { name: DOCS_COPY.docsWysiwygMode, exact: true }).click();
    await page.waitForTimeout(700);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await expect(page.locator('.docs-paper strong')).toHaveCount(1);
    await expect(page.locator('.docs-paper strong')).toContainText('而是秩序的输出者。');

    await page.reload();
    await expect(page.locator('.docs-paper strong')).toHaveCount(1);
    await expect(page.locator('.docs-paper strong')).toContainText('而是秩序的输出者。');
  });

  test('深层嵌套引用在编辑与阅读态只保留一层引用竖线且不逐层缩进', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '引用嵌套');
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    const editor = page.locator('[data-docs-editor]');
    await expect(editor).toHaveAttribute('data-mode', 'wysiwyg');
    await expect(page.locator('.ProseMirror')).toBeVisible();
    await page.getByRole('button', { name: DOCS_COPY.docsSourceMode, exact: true }).click();
    await expect(editor).toHaveAttribute('data-mode', 'source');
    const cm = page.locator('.cm-content');
    await expect(cm).toBeVisible();
    await cm.click();
    await page.keyboard.type('>>>>>>>>> 出版时间：2019年3月');
    await page.waitForTimeout(700);
    await page.getByRole('button', { name: DOCS_COPY.docsWysiwygMode, exact: true }).click();

    const nestedInEditor = page.locator('.ProseMirror blockquote blockquote').last();
    await expect(nestedInEditor).toContainText('出版时间：2019年3月');
    expect(await nestedInEditor.evaluate((el) => {
      const cs = getComputedStyle(el);
      return [cs.borderLeftWidth, cs.marginLeft, cs.paddingLeft].join('|');
    })).toBe('0px|0px|0px');

    await page.waitForTimeout(700);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    const nestedInReader = page.locator('.docs-paper blockquote blockquote').last();
    await expect(nestedInReader).toContainText('出版时间：2019年3月');
    expect(await nestedInReader.evaluate((el) => {
      const cs = getComputedStyle(el);
      return [cs.borderLeftWidth, cs.marginLeft, cs.paddingLeft].join('|');
    })).toBe('0px|0px|0px');
  });
});
