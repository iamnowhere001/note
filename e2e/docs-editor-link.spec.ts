import { expect, test, type Page } from '@playwright/test';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { trackErrors, waitReady } from './helpers.ts';

type WindowWithOpened = Window & { __opened?: unknown[][] };

async function stepLeft(page: Page, times: number): Promise<void> {
  for (let i = 0; i < times; i += 1) await page.keyboard.press('ArrowLeft');
}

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

test.describe('文档链接编辑（M153-01）', () => {
  test('链接浮条编辑文本与地址：保留加粗、一步撤销、源码 Markdown 同步', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await openNewDoc(page, '链接编辑');
    await enterEditor(page);
    await toSource(page);
    await page.locator('.cm-content').click();
    await page.keyboard.insertText('**前文[旧词](https://example.com/a)后文**');
    await page.waitForTimeout(500);
    await toWysiwyg(page);
    const pm = page.locator('.ProseMirror');
    await expect(pm.locator('a[href="https://example.com/a"]')).toHaveText('旧词');

    // 光标落进链接（段首计入链接）→ 浮条出现，显示地址并露出三个动作
    await pm.locator('p').first().click();
    await stepLeft(page, 20);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    const bubble = page.locator('.docs-link-bubble');
    await expect(bubble).toBeVisible();
    await expect(bubble).toContainText('https://example.com/a');
    await expect(bubble.getByRole('button', { name: DOCS_COPY.docsLinkEdit })).toBeVisible();
    await expect(bubble.getByRole('button', { name: DOCS_COPY.docsLinkRemove })).toBeVisible();
    await expect(bubble.getByRole('button', { name: DOCS_COPY.docsLinkOpen })).toBeVisible();

    // 浮条「编辑链接」打开双字段弹层：预填当前文本与地址
    await bubble.getByRole('button', { name: DOCS_COPY.docsLinkEdit }).click();
    const dialog = page.locator('.docs-link-dialog');
    await expect(dialog).toBeVisible();
    const textInput = dialog.getByRole('textbox', { name: DOCS_COPY.docsLinkTextLabel });
    const hrefInput = dialog.getByRole('textbox', { name: DOCS_COPY.docsLinkTitle });
    await expect(textInput).toHaveValue('旧词');
    await expect(hrefInput).toHaveValue('https://example.com/a');
    await textInput.fill('新词');
    await hrefInput.fill('https://example.com/b');
    await dialog.getByRole('button', { name: DOCS_COPY.docsLinkApply }).click();
    await expect(dialog).toHaveCount(0);
    await expect(pm.locator('a[href="https://example.com/b"]')).toHaveText('新词');
    await expect(pm.locator('a[href="https://example.com/a"]')).toHaveCount(0);
    await expect(pm.locator('strong')).toHaveText('前文新词后文');

    // ⌘Z 一步撤销：文字与地址一起还原
    await page.keyboard.press('Meta+z');
    await expect(pm.locator('a[href="https://example.com/a"]')).toHaveText('旧词');
    await expect(pm.locator('strong')).toHaveText('前文旧词后文');

    // 再改一次，切源码确认 Markdown 同步
    await pm.locator('p').first().click();
    await stepLeft(page, 20);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(bubble).toBeVisible();
    await bubble.getByRole('button', { name: DOCS_COPY.docsLinkEdit }).click();
    await expect(dialog).toBeVisible();
    await textInput.fill('终稿');
    await hrefInput.fill('https://example.com/final');
    await dialog.getByRole('button', { name: DOCS_COPY.docsLinkApply }).click();
    await expect(dialog).toHaveCount(0);
    await toSource(page);
    await expect(page.locator('.cm-content')).toContainText('**前文[终稿](https://example.com/final)后文**');
    expect(errors).toEqual([]);
  });

  test('无效链接报错、空文本回退为地址、浮条打开外链传 noopener / noreferrer', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await openNewDoc(page, '链接校验');
    await enterEditor(page);
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('正文');
    await page.keyboard.press('End');
    await page.keyboard.press('Meta+k');
    const dialog = page.locator('.docs-link-dialog');
    await expect(dialog).toBeVisible();
    const textInput = dialog.getByRole('textbox', { name: DOCS_COPY.docsLinkTextLabel });
    const hrefInput = dialog.getByRole('textbox', { name: DOCS_COPY.docsLinkTitle });
    await expect(textInput).toHaveValue('');

    await hrefInput.fill('javascript:alert(1)');
    await dialog.getByRole('button', { name: DOCS_COPY.docsLinkApply }).click();
    await expect(dialog.getByRole('alert')).toHaveText(DOCS_COPY.docsLinkInvalid);
    await expect(pm.locator('a')).toHaveCount(0);

    await hrefInput.fill('https://example.com/open');
    await dialog.getByRole('button', { name: DOCS_COPY.docsLinkApply }).click();
    await expect(dialog).toHaveCount(0);
    await expect(pm.locator('a[href="https://example.com/open"]')).toHaveText('https://example.com/open');
    await expect(pm).toHaveText('正文https://example.com/open');

    await page.evaluate(() => {
      const w = window as WindowWithOpened;
      w.__opened = [];
      w.open = (...args: unknown[]) => {
        w.__opened?.push(args);
        return null;
      };
    });
    await pm.locator('p').first().click();
    await stepLeft(page, 40);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    const bubble = page.locator('.docs-link-bubble');
    await expect(bubble).toBeVisible();
    await bubble.getByRole('button', { name: DOCS_COPY.docsLinkOpen }).click();
    const opened = await page.evaluate(() => (window as WindowWithOpened).__opened ?? []);
    expect(opened).toEqual([['https://example.com/open', '_blank', 'noopener,noreferrer']]);
    expect(errors).toEqual([]);
  });

  test('内链文字只读：浮条保留但不提供打开，弹层只改链接', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '内链只读');
    await enterEditor(page);
    await toSource(page);
    await page.locator('.cm-content').click();
    await page.keyboard.insertText('[文档一](doc:missing-doc)');
    await page.waitForTimeout(500);
    await toWysiwyg(page);
    const pm = page.locator('.ProseMirror');
    await pm.locator('p').first().click();
    await stepLeft(page, 20);
    const bubble = page.locator('.docs-link-bubble');
    await expect(bubble).toBeVisible();
    await expect(bubble.getByRole('button', { name: DOCS_COPY.docsLinkOpen })).toHaveCount(0);
    await bubble.getByRole('button', { name: DOCS_COPY.docsLinkEdit }).click();
    const dialog = page.locator('.docs-link-dialog');
    await expect(dialog).toBeVisible();
    const textInput = dialog.getByRole('textbox', { name: DOCS_COPY.docsLinkTextLabel });
    const hrefInput = dialog.getByRole('textbox', { name: DOCS_COPY.docsLinkTitle });
    await expect(textInput).toHaveAttribute('readonly', '');
    await expect(textInput).toHaveValue('文档一');
    await expect(dialog).toContainText(DOCS_COPY.docsLinkTextLocked);
    await hrefInput.fill('doc:missing-doc-2');
    await dialog.getByRole('button', { name: DOCS_COPY.docsLinkApply }).click();
    await expect(dialog).toHaveCount(0);
    await expect(pm).toHaveText('文档一');
    // 内链 DOM 的 href 由 Milkdown 清洗为空串，改后地址以源码 Markdown 为准
    await toSource(page);
    await expect(page.locator('.cm-content')).toContainText('[文档一](doc:missing-doc-2)');
  });

  test('窄屏 390 弹层不溢出视口', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '窄屏链接');
    await enterEditor(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('窄屏链接文字');
    await page.keyboard.press('Meta+k');
    const dialog = page.locator('.docs-link-dialog');
    await expect(dialog).toBeVisible();
    const geom = await page.evaluate(() => {
      const b = document.querySelector('.docs-link-dialog')!.getBoundingClientRect();
      return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, vw: window.innerWidth, vh: window.innerHeight };
    });
    expect(geom.left).toBeGreaterThanOrEqual(0);
    expect(geom.right).toBeLessThanOrEqual(geom.vw);
    expect(geom.top).toBeGreaterThanOrEqual(0);
    expect(geom.bottom).toBeLessThanOrEqual(geom.vh);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('底部段落打开链接弹层向上翻转，不溢出视口', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '底部链接');
    await enterEditor(page);
    await toSource(page);
    await page.locator('.cm-content').click();
    const md = Array.from({ length: 30 }, (_, i) => `第 ${i + 1} 段：底部翻转测试内容。`).join('\n\n');
    await page.keyboard.insertText(md);
    await page.waitForTimeout(500);
    await toWysiwyg(page);
    const pm = page.locator('.ProseMirror');
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(250);
    await pm.locator('p').last().click();
    await page.keyboard.press('End');
    await page.keyboard.press('Meta+k');
    const dialog = page.locator('.docs-link-dialog');
    await expect(dialog).toBeVisible();
    const geom = await page.evaluate(() => {
      const b = document.querySelector('.docs-link-dialog')!.getBoundingClientRect();
      const lastP = [...document.querySelectorAll('.ProseMirror p')].at(-1)!.getBoundingClientRect();
      const range = window.getSelection()!.rangeCount > 0 ? window.getSelection()!.getRangeAt(0).getBoundingClientRect() : null;
      const caretTop = range && range.height > 0 ? range.top : lastP.top;
      return { top: b.top, bottom: b.bottom, vh: window.innerHeight, caretTop };
    });
    expect(geom.top).toBeGreaterThanOrEqual(0);
    expect(geom.bottom).toBeLessThanOrEqual(geom.vh);
    // coordsAtPos 与 DOM 选区矩形有几像素行高差，留 16px 容差确认弹层翻到了锚点上方
    expect(geom.bottom).toBeLessThanOrEqual(geom.caretTop + 16);
  });
});