import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { trackErrors, waitReady } from './helpers.ts';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

const NOW = 1_760_000_000_000;

function kb() {
  return {
    id: 'kb1',
    title: '块对齐测试库',
    description: '',
    icon: null,
    sortOrder: 0,
    pinned: false,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    serverRev: 1,
    dirty: false,
    localEditSeq: 1,
    neverSynced: false,
  };
}

function doc(id: string, title: string, content: string) {
  return {
    id,
    kbId: 'kb1',
    parentId: null,
    title,
    content,
    icon: null,
    sortOrder: 0,
    pinned: false,
    createdAt: NOW,
    clientCreatedAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    serverRev: 1,
    dirty: false,
    localEditSeq: 1,
    neverSynced: false,
  };
}

interface SeedStore {
  putKb(k: unknown): void;
  putDoc(d: unknown): void;
  getDoc(id: string): { content: string } | null;
}

async function seedDoc(page: Page, content: string, docId = 'doc1'): Promise<void> {
  await page.evaluate(
    ({ kb, doc }) => {
      const store = (window as unknown as { __noteTest?: { store: SeedStore } }).__noteTest?.store;
      if (!store) throw new Error('store missing');
      store.putKb(kb);
      store.putDoc(doc);
    },
    { kb: kb(), doc: doc(docId, '混排文档', content) },
  );
  await page.waitForTimeout(150);
  await page.evaluate((id) => {
    location.hash = `#/docs/kb1/${id}`;
  }, docId);
  await expect(page.locator('.docs-paper')).toBeVisible();
}

async function enterEdit(page: Page): Promise<void> {
  await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
  await expect(page.locator('[data-docs-editor]')).toBeVisible();
  await expect(page.locator('.ProseMirror')).toBeVisible();
  await page.waitForTimeout(350);
}

async function savedContent(page: Page, docId = 'doc1'): Promise<string> {
  return page.evaluate((id) => {
    const store = (window as unknown as { __noteTest?: { store: SeedStore } }).__noteTest!.store;
    return store.getDoc(id)?.content ?? '';
  }, docId);
}

const MIXED = [
  '> [!NOTE]',
  '> 提示正文第一段',
  '',
  '> [!WARNING]',
  '> 注意正文内容',
  '',
  '```ts',
  'const a = 1;',
  '```',
  '',
  '```',
  'plain code',
  '```',
  '',
  '| 名称 | 数量 | 说明 | 长列一 | 长列二 |',
  '| --- | ---: | :---: | --- | --- |',
  '| 甲 | 3 | 中间 | 长内容长内容长内容 | 尾列长内容长内容 |',
  '',
  '- [ ] 待办一',
  '- [x] 待办二',
  '',
].join('\n');

test.describe('编辑态块级对齐（M88-05）', () => {
  test('提示块默认所见即所得，类型标签与阅读态一致，编辑保存保留 marker 源文本', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const md = ['> [!NOTE]', '> 提示正文第一段', '', '> [!WARNING]', '> 注意正文内容', ''].join('\n');
    await seedDoc(page, md);
    await enterEdit(page);
    await expect(page.locator('[data-docs-editor]')).toHaveAttribute('data-mode', 'wysiwyg');
    const pm = page.locator('.ProseMirror');
    await expect(pm.locator('.docs-callout.docs-callout-note')).toHaveCount(1);
    await expect(pm.locator('.docs-callout.docs-callout-note .docs-callout-label')).toHaveText(DOCS_COPY.calloutNote);
    await expect(pm.locator('.docs-callout.docs-callout-warning .docs-callout-label')).toHaveText(DOCS_COPY.calloutWarning);
    await expect(pm.locator('.docs-callout-marker').first()).toHaveCSS('display', 'none');

    const firstCalloutP = pm.locator('.docs-callout-note .docs-callout-body p').first();
    await firstCalloutP.click();
    await page.keyboard.press('End');
    await page.keyboard.type('（已改）');
    await expect(firstCalloutP).toContainText('提示正文第一段（已改）');
    await page.waitForTimeout(800);
    const saved = await savedContent(page);
    expect(saved).toContain('> [!NOTE]\n> 提示正文第一段（已改）');
    expect(saved).toContain('> [!WARNING]\n> 注意正文内容');

    const a11y = await new AxeBuilder({ page }).analyze();
    expect(
      a11y.violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => `${v.id}: ${v.help}`),
    ).toEqual([]);

    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    const paper = page.locator('.docs-paper');
    await expect(paper.locator('.docs-callout-note .docs-callout-label')).toHaveText(DOCS_COPY.calloutNote);
    await expect(paper.locator('.docs-callout-note')).toContainText('提示正文第一段（已改）');
    await expect(paper.locator('.docs-callout-warning')).toContainText('注意正文内容');
    expect(errors).toEqual([]);
  });

  test('代码块语言标签与复制：无语言省略标签，复制纯代码不抢焦点不产生编辑', async ({ page }) => {
    await waitReady(page);
    const fence = '```';
    const md = ['```ts', 'const a = 1;', fence, '', fence, 'plain code', fence, ''].join('\n');
    await seedDoc(page, md);
    await enterEdit(page);
    const pm = page.locator('.ProseMirror');
    const blocks = pm.locator('figure.docs-code.docs-code-editor');
    await expect(blocks).toHaveCount(2);
    await expect(blocks.nth(0).locator('.docs-code-lang')).toHaveText('ts');
    await expect(blocks.nth(1).locator('.docs-code-lang')).toHaveCount(0);
    await expect(blocks.nth(1).locator('.docs-code-head')).toHaveClass(/is-langless/);
    await expect(blocks.nth(0).getByRole('button', { name: DOCS_COPY.codeCopyLabel })).toBeVisible();

    const code = blocks.nth(0).locator('pre code');
    await code.click();
    await page.keyboard.press('End');
    const before = await savedContent(page);
    await blocks.nth(0).locator('.docs-code-copy').click();
    await expect(blocks.nth(0).locator('.docs-code-status')).toHaveText(DOCS_COPY.codeCopied);
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    expect(clip.trim()).toBe('const a = 1;');
    expect(await page.evaluate(() => !!document.activeElement?.closest('.ProseMirror'))).toBe(true);
    await expect(blocks.nth(0).locator('.docs-code-copy')).not.toBeFocused();
    await expect(blocks.nth(0).locator('pre code')).toHaveText('const a = 1;');
    await page.waitForTimeout(800);
    expect(await savedContent(page)).toBe(before);
  });

  test('表格 390 横向滚动不撑破页面，表头/对齐与阅读态一致，键盘单元格与撤销回归', async ({ page }) => {
    await waitReady(page);
    await seedDoc(page, MIXED);
    await enterEdit(page);
    const pm = page.locator('.ProseMirror');
    const wrap = pm.locator('.docs-table-wrap');
    await expect(wrap).toHaveCount(1);
    await expect(wrap).toHaveAttribute('role', 'region');
    await expect(wrap).toHaveAttribute('aria-label', DOCS_COPY.tableRegion);
    const table = wrap.locator('table.docs-table');
    await expect(table.locator('th')).toHaveCount(5);
    await expect(table.locator('td')).toHaveCount(5);
    const aligns = await table.locator('th').evaluateAll((ths) => ths.map((th) => getComputedStyle(th).textAlign));
    expect(aligns).toEqual(['left', 'right', 'center', 'left', 'left']);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    const scroll = await wrap.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
    expect(scroll.sw).toBeGreaterThan(scroll.cw);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    // 键盘进入单元格编辑 + Tab 跳下一个单元格 + 撤销当前编辑
    const cells = table.locator('td');
    await cells.first().click();
    await page.keyboard.press('End');
    await page.keyboard.type('改');
    await expect(cells.first()).toHaveText('甲改');
    await page.waitForTimeout(600);
    await page.keyboard.press('Tab');
    await page.keyboard.type('新');
    const texts = await cells.allInnerTexts();
    expect(texts.filter((t) => t.includes('新')).length).toBe(1);
    await expect(cells.first()).toHaveText('甲改');
    await page.waitForTimeout(600);
    await page.keyboard.press('Meta+z');
    await expect(cells.first()).toHaveText('甲改');
    const afterUndo = await cells.allInnerTexts();
    expect(afterUndo.filter((t) => t.includes('新')).length).toBe(0);

    await page.waitForTimeout(800);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    const paperTable = page.locator('.docs-paper .docs-table');
    await expect(paperTable.locator('th')).toHaveCount(5);
    const paperAligns = await paperTable.locator('th').evaluateAll((ths) => ths.map((th) => th.style.textAlign));
    expect(paperAligns).toEqual(['', 'right', 'center', '', '']);
  });

  test('混排文档编辑往返：提示块/代码块/表格/任务列表读取一致、无关源字节保留且 axe 干净', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await seedDoc(page, MIXED);
    await enterEdit(page);
    const pm = page.locator('.ProseMirror');
    await expect(pm.locator('.docs-callout')).toHaveCount(2);
    await expect(pm.locator('figure.docs-code')).toHaveCount(2);
    await expect(pm.locator('.docs-table-wrap table.docs-table')).toHaveCount(1);
    await expect(pm.locator('li[data-item-type="task"]')).toHaveCount(2);

    const a11y = await new AxeBuilder({ page }).analyze();
    expect(
      a11y.violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => `${v.id}: ${v.help}`),
    ).toEqual([]);

    await page.waitForTimeout(700);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    const saved = await savedContent(page);
    for (const line of ['> [!NOTE]', '> [!WARNING]', '```ts', 'const a = 1;', 'plain code', '| --- | ---: | :---: | --- | --- |', '- [ ] 待办一', '- [x] 待办二']) {
      expect(saved).toContain(line);
    }
    const paper = page.locator('.docs-paper');
    await expect(paper.locator('.docs-callout')).toHaveCount(2);
    await expect(paper.locator('.docs-code')).toHaveCount(2);
    await expect(paper.locator('.docs-table')).toHaveCount(1);
    await expect(paper.locator('.docs-task-item')).toHaveCount(2);
    expect(errors).toEqual([]);
  });
});
