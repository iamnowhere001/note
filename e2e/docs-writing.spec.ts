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

test.describe('文档写作模式（M68-04）', () => {
  test('专注模式：⌘. 隐藏壳层且正文不移动，顶部悬停出现退出，Esc 退出，不记忆', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await openNewDoc(page, '专注文档');
    await enterEdit(page);
    await page.locator('.ProseMirror').click();
    await page.keyboard.type('专注正文');
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await expect(page.locator('.docs-paper')).toContainText('专注正文');

    // 更多菜单第一组有专注与打字机开关
    await page.getByRole('button', { name: DOCS_COPY.docsMoreMenu }).click();
    await expect(page.getByRole('menuitemradio', { name: DOCS_COPY.docsFocusMode })).toBeVisible();
    await expect(page.getByRole('menuitemradio', { name: DOCS_COPY.docsTypewriter })).toBeVisible();
    await page.keyboard.press('Escape');

    const before = await page.locator('.docs-paper').boundingBox();
    await page.locator('body').click({ position: { x: 5, y: 400 } });
    await page.keyboard.press('Meta+.');
    await expect(page.locator('body')).toHaveAttribute('data-docs-focus', 'true');
    await expect(page.locator('.sidebar')).toBeHidden();
    await expect(page.locator('.topbar')).toBeHidden();
    await expect(page.locator('.docs-rail')).toBeHidden();
    await expect(page.locator('.docs-outline')).toBeHidden();
    await expect(page.locator('.docs-toolbar')).toBeHidden();
    await expect(page.locator('.docs-paper')).toBeVisible();
    const during = await page.locator('.docs-paper').boundingBox();
    expect(Math.abs((during?.x ?? 0) - (before?.x ?? 0))).toBeLessThanOrEqual(2);
    expect(Math.abs((during?.y ?? 0) - (before?.y ?? 0))).toBeLessThanOrEqual(2);

    // 鼠标进入顶部空条 0.4s 后显示退出按钮
    const strip = page.locator('.docs-focus-strip');
    await strip.hover();
    await expect(page.getByRole('button', { name: DOCS_COPY.docsExitFocus })).toBeHidden();
    await expect(page.getByRole('button', { name: DOCS_COPY.docsExitFocus })).toBeVisible({ timeout: 3000 });
    await page.getByRole('button', { name: DOCS_COPY.docsExitFocus }).click();
    await expect(page.locator('body')).not.toHaveAttribute('data-docs-focus', 'true');
    // 进入知识库后主侧栏收起：退出专注恢复的是知识库文档树与大纲
    await expect(page.locator('.sidebar')).toHaveCount(0);
    await expect(page.locator('.docs-rail')).toBeVisible();
    await expect(page.locator('.docs-outline')).toBeVisible();
    const after = await page.locator('.docs-paper').boundingBox();
    expect(Math.abs((after?.x ?? 0) - (before?.x ?? 0))).toBeLessThanOrEqual(2);

    // Esc 退出专注；刷新后不记忆
    await page.keyboard.press('Meta+.');
    await expect(page.locator('body')).toHaveAttribute('data-docs-focus', 'true');
    await page.keyboard.press('Escape');
    await expect(page.locator('body')).not.toHaveAttribute('data-docs-focus', 'true');
    await page.keyboard.press('Meta+.');
    await expect(page.locator('body')).toHaveAttribute('data-docs-focus', 'true');
    await page.reload();
    await expect(page.locator('body')).not.toHaveAttribute('data-docs-focus', 'true');
    await expect(page.locator('.sidebar')).toHaveCount(0);
    await expect(page.locator('.docs-rail')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('打字机模式：快捷键开关、偏好持久化，按键后光标行居中对齐', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '打字机');
    await enterEdit(page);
    // 切源码模式灌入长文
    await page.getByRole('button', { name: DOCS_COPY.docsSourceMode, exact: true }).click();
    await page.locator('.cm-content').click();
    const lines = Array.from({ length: 80 }, (_, i) => `第 ${i + 1} 行长文本内容`).join('\n');
    await page.keyboard.insertText(lines);
    await page.keyboard.press('Meta+Enter');
    await page.waitForTimeout(700);

    await enterEdit(page);
    await expect(page.locator('[data-docs-editor]')).toHaveAttribute('data-mode', 'wysiwyg');
    // 点击正文偏下处放置光标（去掉常驻工具条后版面上移，需光标行在视口中线下方才触发居中）
    const pmBox = await page.locator('.ProseMirror').boundingBox();
    await page.locator('.ProseMirror').click({ position: { x: 80, y: Math.max(40, (pmBox?.height ?? 400) - 24) } });
    await page.keyboard.press('Control+Meta+t');
    await expect(page.locator('[data-docs-editor]')).toHaveAttribute('data-typewriter', 'true');

    // 点击放在可见处的段落：不主动滚动（先等开启打字机后的首次居中动画稳定）
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBeGreaterThan(0);
    await page.waitForTimeout(600);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(0);
    const first = page.locator('.ProseMirror p').first();
    await first.click();
    const beforeClickScroll = await page.evaluate(() => window.scrollY);
    await first.click();
    expect(await page.evaluate(() => window.scrollY)).toBe(beforeClickScroll);

    // 按键触发居中：光标行接近视口中线
    for (let i = 0; i < 30; i += 1) await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(700);
    const offset = await page.evaluate(() => {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return 9999;
      const r = sel.getRangeAt(0).getBoundingClientRect();
      return Math.abs((r.top + r.bottom) / 2 - window.innerHeight / 2);
    });
    expect(offset).toBeLessThan(60);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

    // 全局偏好：刷新后仍在
    await page.keyboard.press('Meta+Enter');
    await page.reload();
    await enterEdit(page);
    await expect(page.locator('[data-docs-editor]')).toHaveAttribute('data-typewriter', 'true');
  });

  test('段落聚焦：⌘⇧F 开关、其余块变淡、选区时暂停、刷新后保持偏好', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '段落聚焦');
    await enterEdit(page);
    await page.locator('.ProseMirror').click();
    await page.keyboard.type('第一段');
    await page.keyboard.press('Enter');
    await page.keyboard.type('第二段');
    await page.keyboard.press('Enter');
    await page.keyboard.type('第三段');

    await expect(page.locator('[data-docs-editor]')).toHaveAttribute('data-paragraph-focus', 'false');
    await page.keyboard.press('Meta+Shift+f');
    await expect(page.locator('[data-docs-editor]')).toHaveAttribute('data-paragraph-focus', 'true');
    const paras = page.locator('.ProseMirror p');
    await expect(paras).toHaveCount(3);
    // 光标在第三段：其余段落变淡
    await expect(paras.nth(0)).toHaveClass(/docs-dim-block/);
    await expect(paras.nth(1)).toHaveClass(/docs-dim-block/);
    await expect(paras.nth(2)).not.toHaveClass(/docs-dim-block/);

    // 弱色令牌可读（非透明）
    const dimColor = await paras.nth(1).evaluate((el) => getComputedStyle(el).color);
    expect(dimColor).not.toBe('rgba(0, 0, 0, 0)');

    // 选中文字时暂停变淡
    await page.keyboard.press('Shift+Home');
    await expect(page.locator('.ProseMirror .docs-dim-block')).toHaveCount(0);
    await page.keyboard.press('ArrowRight');
    await page.evaluate(() => window.getSelection()?.collapseToEnd());
    await page.keyboard.press('Meta+Shift+f');
    await expect(page.locator('[data-docs-editor]')).toHaveAttribute('data-paragraph-focus', 'false');
    await expect(page.locator('.ProseMirror .docs-dim-block')).toHaveCount(0);

    // 打开并刷新后偏好保持
    await page.keyboard.press('Meta+Shift+f');
    await expect(page.locator('[data-docs-editor]')).toHaveAttribute('data-paragraph-focus', 'true');
    await page.keyboard.press('Meta+Enter');
    await page.reload();
    await enterEdit(page);
    await expect(page.locator('[data-docs-editor]')).toHaveAttribute('data-paragraph-focus', 'true');
  });
});

test.describe('空白文档起笔模板（M175-03）', () => {
  test('空态给出四个模板，点「读书笔记」进入编辑并带出小节，完成编辑后正文仍在', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await openNewDoc(page, '模板文档');
    const group = page.getByRole('group', { name: DOCS_COPY.docsEmptyTemplatesLabel });
    await expect(group).toBeVisible();
    for (const label of [
      DOCS_COPY.docsTemplateDecision,
      DOCS_COPY.docsTemplateReading,
      DOCS_COPY.docsTemplateRetro,
      DOCS_COPY.docsTemplateWeekly,
    ]) {
      await expect(group.getByRole('button', { name: label })).toBeVisible();
    }
    // 主入口仍在：开始写 / 从卡片起文 不被模板挤掉
    await expect(page.getByRole('button', { name: DOCS_COPY.docsEmptyAction })).toBeVisible();
    await expect(page.getByRole('button', { name: DOCS_COPY.docsEmptyFromCards })).toBeVisible();

    await group.getByRole('button', { name: DOCS_COPY.docsTemplateReading }).click();
    await expect(page.locator('[data-docs-editor]')).toBeVisible({ timeout: 15000 });
    const editor = page.locator('.ProseMirror');
    await expect(editor).toContainText('这本书在说什么');
    await expect(editor).toContainText('接下来想做的一件事');

    await editor.click();
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await expect(page.locator('.docs-paper')).toContainText('这本书在说什么');
    await expect(page.locator('.docs-paper')).toContainText('接下来想做的一件事');
    expect(errors).toEqual([]);
  });
});
