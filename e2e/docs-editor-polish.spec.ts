import { expect, test, type Page } from '@playwright/test';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { trackErrors, waitReady } from './helpers.ts';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

const LONG_MD = [
  '# 标题甲',
  '',
  '**加粗词** 与普通文字，旧词出现。',
  '',
  ...Array.from({ length: 80 }, (_, i) => `第 ${i + 1} 段：长文内容用来测试滚动与查找条。`),
].join('\n\n');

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
}

async function enterEditor(page: Page): Promise<void> {
  await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
  await expect(page.locator('[data-docs-editor]')).toBeVisible();
  await expect(page.locator('.ProseMirror')).toBeVisible();
  await page.waitForTimeout(250);
}

async function toSource(page: Page): Promise<void> {
  await page.getByRole('button', { name: DOCS_COPY.docsSourceMode, exact: true }).click();
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.locator('.cm-content').click();
}

async function toWysiwyg(page: Page): Promise<void> {
  await page.getByRole('button', { name: DOCS_COPY.docsWysiwygMode, exact: true }).click();
  await expect(page.locator('.ProseMirror')).toBeVisible();
  await page.waitForTimeout(250);
}

async function loadLongDoc(page: Page): Promise<void> {
  await toSource(page);
  await page.keyboard.insertText(LONG_MD);
  await page.waitForTimeout(500);
  await toWysiwyg(page);
}

async function synthPaste(page: Page, html: string, text: string, shift = false): Promise<void> {
  await page.evaluate(
    ({ html, text, shift }) => {
      const el = document.querySelector('.ProseMirror');
      if (!el) return;
      const dt = new DataTransfer();
      dt.setData('text/html', html);
      dt.setData('text/plain', text);
      if (shift)
        el.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', metaKey: true, shiftKey: true, bubbles: true }));
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    },
    { html, text, shift },
  );
  await page.waitForTimeout(250);
}

test.describe('文档编辑器打磨（M88-01）', () => {
  test('查找命中过期后替换不误伤、滚动后查找与链接浮层不跳顶', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await openNewDoc(page, '查找与浮层');
    await enterEditor(page);
    const pm = page.locator('.ProseMirror');

    // 过期命中：打开查找后正文头部插入文字，替换仍命中 AA 而非旧偏移
    await pm.click();
    await page.keyboard.type('AA bb AA cc AA');
    await page.keyboard.press('Meta+f');
    const bar = page.locator('.docs-find-bar');
    await expect(bar).toBeVisible();
    await bar.getByRole('textbox', { name: DOCS_COPY.docsFindPlaceholder }).fill('AA');
    await expect(bar.locator('.docs-find-count')).toContainText('1/3');
    await pm.click({ position: { x: 2, y: 8 } });
    await page.keyboard.press('Home');
    await page.keyboard.type('ZZ ');
    await bar.getByRole('button', { name: DOCS_COPY.docsReplaceOne, exact: true }).click();
    await bar.getByRole('textbox', { name: DOCS_COPY.docsReplacePlaceholder }).fill('X');
    await bar
      .locator('.docs-find-row')
      .nth(1)
      .getByRole('button', { name: DOCS_COPY.docsReplaceOne, exact: true })
      .click();
    await expect(pm).toHaveText('ZZ X bb AA cc AA');
    await expect(bar.locator('.docs-find-count')).toContainText('1/2');
    await page.keyboard.press('Escape');
    await expect(bar).toHaveCount(0);

    // 长文滚动后打开查找/链接：不跳顶且浮层在视口内
    await page.keyboard.press('Meta+a');
    await page.keyboard.press('Backspace');
    await loadLongDoc(page);
    await page.evaluate(() => window.scrollTo(0, 1500));
    await page.waitForTimeout(200);
    await page.keyboard.press('Meta+f');
    await expect(bar).toBeVisible();
    const findBox = await bar.boundingBox();
    expect(findBox).not.toBeNull();
    expect(findBox!.y).toBeGreaterThan(0);
    expect(findBox!.y).toBeLessThan(300);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(1200);
    await page.keyboard.press('Escape');
    await expect(bar).toHaveCount(0);
    expect(await page.evaluate(() => !!document.activeElement?.closest('.ProseMirror'))).toBe(true);

    await page.evaluate(() => window.scrollTo(0, 1500));
    await page.waitForTimeout(200);
    await page.keyboard.press('Meta+k');
    const dialog = page.locator('.docs-link-dialog');
    await expect(dialog).toBeVisible();
    const linkBox = await dialog.boundingBox();
    expect(linkBox).not.toBeNull();
    const vh = await page.evaluate(() => window.innerHeight);
    expect(linkBox!.y).toBeGreaterThanOrEqual(0);
    expect(linkBox!.y + linkBox!.height).toBeLessThanOrEqual(vh);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(1200);
    // Esc 先关浮层，再按才退出编辑
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('选区插入链接、链接浮条出现并可取消、⌘K 预填文本与地址、外点关闭', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '链接浮层');
    await enterEditor(page);
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('链接词');
    await page.keyboard.press('Meta+a');
    const selBar = page.locator('.docs-selection-toolbar');
    await expect(selBar).toBeVisible();
    await selBar.getByRole('button', { name: DOCS_COPY.docsInsertLink, exact: true }).click();
    const dialog = page.locator('.docs-link-dialog');
    await expect(dialog).toBeVisible();
    const textInput = dialog.getByRole('textbox', { name: DOCS_COPY.docsLinkTextLabel });
    const hrefInput = dialog.getByRole('textbox', { name: DOCS_COPY.docsLinkTitle });
    await expect(textInput).toHaveValue('链接词');
    await expect(hrefInput).toHaveValue('');
    await hrefInput.fill('https://example.com');
    await dialog.getByRole('button', { name: DOCS_COPY.docsLinkApply }).click();
    await expect(pm.locator('a[href="https://example.com"]')).toHaveText('链接词');

    // 光标落进链接出现浮条；⌘K 预填文本与地址；点击外部关闭不退出编辑
    await pm.locator('p').first().click();
    for (let i = 0; i < 10; i += 1) await page.keyboard.press('ArrowLeft');
    const bubble = page.locator('.docs-link-bubble');
    await expect(bubble).toBeVisible();
    await expect(bubble).toContainText('https://example.com');
    await page.keyboard.press('Meta+k');
    await expect(dialog).toBeVisible();
    await expect(textInput).toHaveValue('链接词');
    await expect(hrefInput).toHaveValue('https://example.com');
    await page.locator('.docs-editor-title').click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(1);

    // 浮条「取消链接」只去链接保留文字
    await pm.locator('p').first().click();
    for (let i = 0; i < 10; i += 1) await page.keyboard.press('ArrowLeft');
    await expect(bubble).toBeVisible();
    await bubble.getByRole('button', { name: DOCS_COPY.docsLinkRemove }).click();
    await expect(pm.locator('a')).toHaveCount(0);
    await expect(pm).toHaveText('链接词');
  });

  test('斜杠菜单：按查询过滤、空态、Esc 只关菜单不退出编辑、底部不溢出视口', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '斜杠菜单');
    await enterEditor(page);
    const pm = page.locator('.ProseMirror');
    const menu = page.locator('.docs-slash-menu');
    await pm.click();
    await page.keyboard.type('/表');
    await expect(menu).toBeVisible();
    await expect(menu.locator('.docs-slash-item').first()).toHaveText(DOCS_COPY.docsSlashTable);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(1);
    // Esc 后继续输入不弹回
    await page.keyboard.type('xyz');
    await expect(menu).toHaveCount(0);
    await page.keyboard.press('Meta+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('/xyz');
    await expect(menu.locator('.docs-slash-empty')).toHaveText(DOCS_COPY.docsSlashEmpty);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(1);

    // 底部附近向上翻转，不溢出视口
    await page.keyboard.press('Meta+a');
    await page.keyboard.press('Backspace');
    await loadLongDoc(page);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(200);
    await pm.locator('p').last().click();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('/');
    await expect(menu).toBeVisible();
    const geom = await page.evaluate(() => {
      const box = document.querySelector('.docs-slash-menu')!.getBoundingClientRect();
      const caret = window.getSelection()!.getRangeAt(0).getBoundingClientRect();
      return { top: box.top, bottom: box.bottom, caretTop: caret.top, vh: window.innerHeight };
    });
    expect(geom.top).toBeGreaterThanOrEqual(0);
    expect(geom.bottom).toBeLessThanOrEqual(geom.vh);
    expect(geom.top).toBeLessThan(geom.caretTop);
  });

  test('编辑态标题排版对齐阅读态，工具条 1440 单行、390 不溢出且完成编辑可见', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '排版与工具条');
    await enterEditor(page);
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('# 一级标题');
    await page.keyboard.press('Enter');
    await page.keyboard.type('## 二级标题');
    await expect(pm.locator('h1')).toHaveText('一级标题');
    await expect(pm.locator('h2')).toHaveText('二级标题');
    const styles = await pm.evaluate((el) => {
      const pick = (tag: string) => {
        const cs = getComputedStyle(el.querySelector(tag)!);
        return { size: cs.fontSize, weight: cs.fontWeight };
      };
      return { h1: pick('h1'), h2: pick('h2') };
    });
    expect(styles.h1).toEqual({ size: '20px', weight: '600' });
    expect(styles.h2).toEqual({ size: '17px', weight: '600' });

    await expect(page.locator('.docs-editor-toolbar')).toHaveCount(0);
    const topActions = page.locator('.docs-toolbar-actions-edit');
    await expect(topActions.getByRole('button', { name: DOCS_COPY.docsFinishEdit, exact: true })).toBeVisible();
    await expect(topActions.getByRole('button', { name: DOCS_COPY.docsWysiwygMode, exact: true })).toBeVisible();
    await expect(topActions.getByRole('button', { name: DOCS_COPY.docsSourceMode, exact: true })).toBeVisible();
    await expect(topActions.getByRole('button', { name: DOCS_COPY.docsFindPlaceholder, exact: true })).toBeVisible();
    const desktopOverflow = await topActions.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return { left: box.left, right: box.right, w: window.innerWidth, sw: el.scrollWidth, cw: el.clientWidth };
    });
    expect(desktopOverflow.left).toBeGreaterThanOrEqual(0);
    expect(desktopOverflow.right).toBeLessThanOrEqual(desktopOverflow.w + 1);
    expect(desktopOverflow.sw).toBeLessThanOrEqual(desktopOverflow.cw + 1);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    const mobile = await page.evaluate(() => {
      const actions = document.querySelector('.docs-toolbar-actions-edit') as HTMLElement;
      const finish = actions.querySelector('.docs-finish-btn')!.getBoundingClientRect();
      const more = actions.querySelector('.docs-menu-wrap button')!.getBoundingClientRect();
      const box = actions.getBoundingClientRect();
      return {
        docW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
        left: box.left,
        right: box.right,
        finishLeft: finish.left,
        finishRight: finish.right,
        moreRight: more.right,
      };
    });
    expect(mobile.docW).toBeLessThanOrEqual(mobile.innerW);
    expect(mobile.left).toBeGreaterThanOrEqual(0);
    expect(mobile.right).toBeLessThanOrEqual(390);
    expect(mobile.finishLeft).toBeGreaterThanOrEqual(0);
    expect(mobile.finishRight).toBeLessThanOrEqual(390);
    expect(mobile.moreRight).toBeLessThanOrEqual(390);
  });

  test('剪贴板：复制带格式选区写出 Markdown/HTML，⌘⇧V 与代码块内粘贴强制纯文本', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '剪贴板');
    await enterEditor(page);
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('加粗词 与普通文字');
    await page.keyboard.press('Meta+a');
    await page
      .locator('.docs-selection-toolbar')
      .getByRole('button', { name: DOCS_COPY.docsBold, exact: true })
      .click();
    await expect(pm.locator('strong')).toHaveCount(1);
    await pm.locator('strong').click();
    await page.keyboard.press('Shift+Home');
    await page.keyboard.press('Meta+c');
    await page.waitForTimeout(250);
    const clip = await page.evaluate(async () => {
      const out: Record<string, string> = {};
      const items = await navigator.clipboard.read();
      for (const item of items) {
        for (const type of item.types) out[type] = await (await item.getType(type)).text();
      }
      return out;
    });
    expect(clip['text/plain'] ?? '').toContain('**');
    expect(clip['text/html'] ?? '').toContain('<strong>');

    await page.keyboard.press('Meta+a');
    await page.keyboard.press('Backspace');
    await pm.click();
    await synthPaste(page, '<p><strong>富文本内容</strong></p>', '纯文本内容');
    await expect(pm.locator('strong', { hasText: '富文本内容' })).toHaveCount(1);

    await page.keyboard.press('Meta+a');
    await page.keyboard.press('Backspace');
    await synthPaste(page, '<p><strong>富文本内容</strong></p>', '纯文本内容', true);
    await expect(pm).toHaveText('纯文本内容');
    await expect(pm.locator('strong')).toHaveCount(0);

    await page.keyboard.press('Meta+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('/代码');
    await page.locator('.docs-slash-menu').getByRole('option', { name: DOCS_COPY.docsSlashCodeBlock }).click();
    await expect(pm.locator('pre code')).toHaveCount(1);
    await synthPaste(page, '<p><strong>富文本内容</strong></p>', '纯文本内容');
    await expect(pm.locator('pre code')).toHaveCount(1);
    await expect(pm.locator('pre code')).toHaveText('纯文本内容');
    await expect(pm.locator('strong')).toHaveCount(0);
  });

  test('选区工具条跟随页面滚动，选区滚出视口后隐藏', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '选区工具条');
    await enterEditor(page);
    await loadLongDoc(page);
    const bar = page.locator('.docs-selection-toolbar');
    await page.locator('.ProseMirror p').nth(25).click();
    await page.keyboard.press('Shift+Home');
    await expect(bar).toBeVisible();
    const first = await bar.boundingBox();
    expect(first).not.toBeNull();
    const y1 = await page.evaluate(() => window.scrollY);
    await page.evaluate(() => window.scrollBy(0, -120));
    await page.waitForTimeout(300);
    const second = await bar.boundingBox();
    expect(second).not.toBeNull();
    const y2 = await page.evaluate(() => window.scrollY);
    expect(Math.abs(second!.y - first!.y + (y2 - y1))).toBeLessThanOrEqual(4);
    await page.evaluate(() => window.scrollBy(0, 1400));
    await page.waitForTimeout(300);
    await expect(bar).toHaveCount(0);
  });

  test('正文接近上限轻提示、超限保存失败明确提示且可恢复；标题超长粘贴提示且回车不换行', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '限额提示');
    await enterEditor(page);
    const title = page.locator('.docs-editor-title');
    await title.click();
    await page.keyboard.type('标题');
    await page.keyboard.press('Enter');
    await page.keyboard.type('正文首段');
    await expect(page.locator('.ProseMirror')).toHaveText('正文首段');
    await expect(title).toHaveValue('标题');

    await title.click();
    await page.keyboard.press('Meta+a');
    await page.keyboard.press('Backspace');
    await page.evaluate(() => {
      const el = document.querySelector('.docs-editor-title')!;
      const dt = new DataTransfer();
      dt.setData('text/plain', '长'.repeat(230));
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await expect(page.locator('.docs-editor-title-notice')).toHaveText(DOCS_COPY.docsTitleTooLong(200));
    await title.fill('短标题');
    await expect(page.locator('.docs-editor-title-notice')).toHaveCount(0);

    await toSource(page);
    await page.evaluate(() => {
      const el = document.querySelector('.cm-content')!;
      const dt = new DataTransfer();
      dt.setData('text/plain', '字'.repeat(241_000));
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await expect(page.locator('.docs-editor-save-notice')).toContainText('正文已接近 30 万字上限', { timeout: 5000 });
    await page.locator('.cm-content').click();
    await page.evaluate(() => {
      const el = document.querySelector('.cm-content')!;
      const dt = new DataTransfer();
      dt.setData('text/plain', '字'.repeat(60_000));
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await expect(page.locator('.docs-editor-save-error')).toHaveText(DOCS_COPY.docsContentTooLong, { timeout: 5000 });
    await page.locator('.cm-content').click();
    await page.keyboard.press('Meta+a');
    await page.keyboard.insertText('回归正常内容');
    await expect(page.locator('.docs-editor-save-error')).toHaveCount(0, { timeout: 5000 });
    await expect(page.locator('.docs-editor-save-notice')).toHaveCount(0);
  });

  test('源码模式长文滚动后打开查找，查找面板粘在视口内且提示文案指向编辑器查找', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '源码查找');
    await enterEditor(page);
    await loadLongDoc(page);
    await toSource(page);
    await page.evaluate(() => window.scrollTo(0, 1200));
    await page.waitForTimeout(200);
    await page.keyboard.press('Meta+f');
    const panel = page.locator('.cm-search');
    await expect(panel).toBeVisible();
    const box = await panel.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeLessThan(300);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(1100);
  });
});
