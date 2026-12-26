import { expect, test, type Page } from '@playwright/test';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { makeNote, trackErrors, waitReady } from './helpers.ts';

const NOW = 1_760_000_000_000;
const OLD_TIME = 1_600_000_000_000;

function kb() {
  return {
    id: 'kb1',
    title: '入口与共享头部库',
    description: '',
    icon: null,
    sortOrder: 0,
    pinned: false,
    createdAt: OLD_TIME,
    updatedAt: OLD_TIME,
    deletedAt: null,
    serverRev: 1,
    dirty: false,
    localEditSeq: 1,
    neverSynced: false,
  };
}

function doc(content: string, extra: Record<string, unknown> = {}) {
  return {
    id: 'doc1',
    kbId: 'kb1',
    parentId: null,
    title: '入口测试文档',
    content,
    icon: null,
    sortOrder: 0,
    pinned: false,
    createdAt: OLD_TIME,
    clientCreatedAt: OLD_TIME,
    updatedAt: OLD_TIME,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    serverRev: 1,
    dirty: false,
    localEditSeq: 1,
    neverSynced: false,
    ...extra,
  };
}

interface SeedStore {
  putNote(n: unknown): void;
  putKb(k: unknown): void;
  putDoc(d: unknown): void;
  getDoc(id: string): { content: string; pinned: boolean; updatedAt: number } | null;
}

async function seedDoc(page: Page, content: string, notes: unknown[] = []): Promise<void> {
  await page.evaluate(
    ({ notes, kb, doc }) => {
      const store = (window as unknown as { __noteTest?: { store: SeedStore } }).__noteTest?.store;
      if (!store) throw new Error('store missing');
      for (const n of notes) store.putNote(n);
      store.putKb(kb);
      store.putDoc(doc);
    },
    { notes, kb: kb(), doc: doc(content) },
  );
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    location.hash = '#/docs/kb1/doc1';
  });
  await expect(page.locator('.docs-paper')).toBeVisible();
}

async function saved(page: Page): Promise<{ content: string; pinned: boolean; updatedAt: number }> {
  return page.evaluate(() => {
    const store = (window as unknown as { __noteTest?: { store: SeedStore } }).__noteTest!.store;
    return store.getDoc('doc1')!;
  });
}

test.describe('文档编辑入口与共享头部（M88-06）', () => {
  test('阅读态点击段落进编辑并把光标落到点击处；链接 / 标题锚点 / 拖选 / 卡片嵌入不误触', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const notes = [makeNote('n1', '嵌入卡片内容', NOW)];
    const content = [
      '# 章节标题',
      '',
      '第一段正文内容。',
      '',
      '第二段正文内容，用于点击进入编辑。',
      '',
      '[失效链接](doc:missing)',
      '',
      '[卡片引用](note:n1)',
      '',
      '![卡片嵌入](note:n1)',
      '',
    ].join('\n');
    await seedDoc(page, content, notes);
    const p2 = page.locator('.docs-paper p').filter({ hasText: '第二段' });
    await expect(p2).toBeVisible();

    // 标题锚点不进入编辑
    await page.locator('.docs-paper .docs-heading').first().click();
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    // 失效内链不进入编辑
    await page.locator('.docs-paper .docs-doc-link.is-broken').click();
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    // 拖选不进入编辑
    const box = await p2.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + 8, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.mouse.move(box!.x + 90, box!.y + box!.height / 2, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    // 点击标题区清空选区后点击第二段进入编辑
    await page.locator('.docs-head h1').click();
    await page.mouse.click(box!.x + 40, box!.y + box!.height / 2);
    await expect(page.locator('[data-docs-editor]')).toBeVisible();
    await expect(page.locator('.ProseMirror')).toBeVisible();
    await page.waitForTimeout(350);
    const anchorText = await page.evaluate(() => {
      const sel = window.getSelection();
      const node = sel?.anchorNode;
      if (!node) return '';
      return node.textContent ?? node.parentElement?.textContent ?? '';
    });
    expect(anchorText).toContain('第二段正文内容');

    // E 键进入仍可用
    await page.locator('.docs-toolbar').getByRole('button', { name: DOCS_COPY.docsFinishEdit, exact: true }).click();
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await page.locator('body').click({ position: { x: 5, y: 300 } });
    await page.keyboard.press('e');
    await expect(page.locator('[data-docs-editor]')).toBeVisible();
    await page.locator('.docs-toolbar').getByRole('button', { name: DOCS_COPY.docsFinishEdit, exact: true }).click();
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);

    // 卡片引用 / 嵌入走原跳转、不进入编辑
    await page.locator('.docs-paper .docs-note-ref').click();
    await expect(page).toHaveURL(/#\/note\/n1$/);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await page.evaluate(() => {
      location.hash = '#/docs/kb1/doc1';
    });
    await expect(page.locator('.docs-paper .docs-note-embed')).toBeVisible();
    await page.locator('.docs-paper .docs-note-embed').click();
    await expect(page).toHaveURL(/#\/note\/n1$/);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('两态共享图标 / 标题 / 字数更新时间不跳动；编辑字数与时间随自动保存更新；实时大纲增删标题', async ({ page }) => {
    await waitReady(page);
    const content = ['# 章节甲', '', '正文内容甲。', '', '## 小节乙', '', '正文内容乙。', ''].join('\n');
    await seedDoc(page, content);
    const info = async (titleSel: string) =>
      page.evaluate((sel) => {
        const box = (q: string) => {
          const el = document.querySelector(q);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
        };
        const titleEl = document.querySelector(sel);
        const metaEl = document.querySelector('.docs-head .docs-meta');
        return {
          head: box('.docs-head'),
          icon: box('.docs-head .docs-doc-icon-trigger'),
          meta: box('.docs-head .docs-meta'),
          title: box(sel),
          metaText: metaEl?.textContent ?? '',
          titleText: titleEl instanceof HTMLInputElement || titleEl instanceof HTMLTextAreaElement ? titleEl.value : titleEl?.textContent ?? '',
          titleRect: titleEl ? box(sel) : null,
        };
      }, titleSel);

    const reading = await info('.docs-head h1');
    expect(reading.metaText).toMatch(/^\d+ 字·更新于 2020-09-13/);
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    await expect(page.locator('.ProseMirror')).toBeVisible();
    await page.waitForTimeout(350);
    const editing = await info('.docs-editor-title');
    expect(editing.titleText).toBe('入口测试文档');
    expect(editing.metaText).toBe(reading.metaText);
    expect(Math.abs(editing.icon!.x - reading.icon!.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(editing.icon!.y - reading.icon!.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(editing.meta!.x - reading.meta!.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(editing.meta!.y - reading.meta!.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(editing.title!.x - reading.title!.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(editing.title!.y - reading.title!.y)).toBeLessThanOrEqual(2);

    const pm = page.locator('.ProseMirror');
    await pm.locator('p').first().click();
    await page.keyboard.press('End');
    await page.keyboard.type('新增文字若干');
    const beforeWords = Number(/^(\d+) 字/.exec(reading.metaText)![1]);
    await expect
      .poll(
        async () => {
          const meta = (await info('.docs-editor-title')).metaText;
          const m = /^(\d+) 字·更新于 (\d{4}-\d{2}-\d{2})/.exec(meta);
          if (!m) return false;
          return Number(m[1]) > beforeWords && m[2] !== '2020-09-13';
        },
        { timeout: 4000 },
      )
      .toBe(true);
    const afterEdit = await info('.docs-editor-title');
    const wordMatch = /^(\d+) 字·更新于 (\d{4}-\d{2}-\d{2})/.exec(afterEdit.metaText);
    expect(wordMatch).not.toBeNull();
    expect(Number(wordMatch![1])).toBeGreaterThan(beforeWords);
    expect(wordMatch![2]).not.toBe('2020-09-13');

    // 实时大纲：新增 / 删除标题
    const outline = page.locator('.docs-outline');
    await expect(outline.getByRole('link', { name: '章节甲' })).toBeVisible();
    await expect(outline.getByRole('link', { name: '小节乙' })).toBeVisible();
    await pm.locator('p').first().click();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('/二级标题');
    await page.locator('.docs-slash-menu').getByRole('option', { name: DOCS_COPY.docsSlashHeading2, exact: true }).click();
    await page.keyboard.type('新增小节');
    await expect(outline.getByRole('link', { name: '新增小节' })).toBeVisible({ timeout: 3000 });
    await pm.locator('h2', { hasText: '新增小节' }).click();
    await page.keyboard.press('Home');
    await page.keyboard.press('Shift+End');
    await page.keyboard.press('Backspace');
    await expect(outline.getByRole('link', { name: '新增小节' })).toHaveCount(0, { timeout: 3000 });
  });

  test('编辑态顶栏无置顶 / 历史按钮，更多菜单打开历史先保存退出并展示 diff，返回可继续编辑', async ({ page }) => {
    await waitReady(page);
    await seedDoc(page, '旧内容第一段\n');
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    await expect(page.locator('.ProseMirror')).toBeVisible();
    const toolbar = page.locator('.docs-toolbar');
    await expect(toolbar.getByRole('button', { name: '置顶文档' })).toHaveCount(0);
    await expect(toolbar.getByRole('button', { name: DOCS_COPY.docsHistoryTitle })).toHaveCount(0);
    await expect(toolbar.getByRole('button', { name: DOCS_COPY.docsMoreMenu })).toBeVisible();

    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.press('End');
    await page.keyboard.type('新增保存内容');
    // 不等 400ms 防抖，立即从「更多」菜单打开历史：应先 flush 再退出编辑
    await toolbar.getByRole('button', { name: DOCS_COPY.docsMoreMenu }).click();
    await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsHistoryTitle }).click();
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    const drawer = page.locator('.docs-history-drawer');
    await expect(drawer).toBeVisible();
    expect((await saved(page)).content).toContain('新增保存内容');
    await expect(drawer.locator('.docs-history-row').first()).toBeVisible();
    await drawer.locator('.docs-history-row').first().click();
    const diff = page.locator('.docs-history-diff');
    await expect(diff).toBeVisible();
    await expect(diff).toContainText('新增保存内容');
    await page.getByRole('button', { name: DOCS_COPY.docsHistoryBackCurrent }).click();
    await drawer.getByRole('button', { name: DOCS_COPY.docsHistoryClose }).click();
    await expect(drawer).toHaveCount(0);
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    await expect(page.locator('.ProseMirror')).toContainText('新增保存内容');
  });

  test('长文从中间进出编辑保持阅读滚动位置（⌘Enter 与 Esc 均恢复）', async ({ page }) => {
    await waitReady(page);
    const content = Array.from({ length: 70 }, (_, i) => `第 ${i + 1} 段长文内容，用于验证进出编辑保持滚动位置。`).join('\n\n');
    await seedDoc(page, content + '\n');
    await page.evaluate(() => window.scrollTo(0, 1600));
    await page.waitForTimeout(250);
    const entryScroll = await page.evaluate(() => Math.round(window.scrollY));
    expect(entryScroll).toBeGreaterThan(1000);

    const clickVisibleParagraph = async () => {
      const point = await page.evaluate(() => {
        const ps = Array.from(document.querySelectorAll('.docs-paper > .docs-body > p'));
        for (const p of ps) {
          const r = p.getBoundingClientRect();
          if (r.top > 120 && r.bottom < window.innerHeight - 80) {
            return { x: r.left + 24, y: r.top + r.height / 2 };
          }
        }
        return null;
      });
      expect(point).not.toBeNull();
      await page.mouse.click(point!.x, point!.y);
    };

    await clickVisibleParagraph();
    await expect(page.locator('[data-docs-editor]')).toBeVisible();
    await page.waitForTimeout(350);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await page.waitForTimeout(100);
    expect(Math.abs((await page.evaluate(() => Math.round(window.scrollY))) - entryScroll)).toBeLessThanOrEqual(3);

    await clickVisibleParagraph();
    await expect(page.locator('[data-docs-editor]')).toBeVisible();
    await page.waitForTimeout(350);
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await page.waitForTimeout(100);
    expect(Math.abs((await page.evaluate(() => Math.round(window.scrollY))) - entryScroll)).toBeLessThanOrEqual(3);
  });

  test('标题图标与标题同行；无图标时「添加图标」不占布局行', async ({ page }) => {
    await waitReady(page);
    await seedDoc(page, '正文。');
    const measure = () =>
      page.evaluate(() => {
        const box = (q: string) => {
          const el = document.querySelector(q);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        };
        return {
          head: box('.docs-head'),
          icon: box('.docs-head .docs-doc-icon-trigger'),
          title: box('.docs-head h1'),
          meta: box('.docs-head .docs-meta'),
        };
      });

    // 无图标：标题贴头部顶部，不被「添加图标」挤下一行；幽灵按钮浮在头部上方
    const noIcon = await measure();
    expect(Math.abs(noIcon.title!.y - noIcon.head!.y)).toBeLessThanOrEqual(2);
    expect(noIcon.icon!.y + noIcon.icon!.h).toBeLessThanOrEqual(noIcon.head!.y + 1);

    await page.getByRole('button', { name: DOCS_COPY.docsDocIconAdd }).click();
    await page.getByRole('dialog', { name: DOCS_COPY.docsDocIconLabel }).getByRole('button', { name: '🎯', exact: true }).click();
    await expect(page.getByRole('button', { name: DOCS_COPY.docsDocIconChange })).toBeVisible();

    // 有图标：图标在标题左侧同一行，头部高度不因图标多出一行
    const withIcon = await measure();
    expect(withIcon.icon!.x + withIcon.icon!.w).toBeLessThanOrEqual(withIcon.title!.x);
    expect(Math.abs(withIcon.icon!.y - withIcon.title!.y)).toBeLessThanOrEqual(8);
    expect(Math.abs(withIcon.title!.y - withIcon.head!.y)).toBeLessThanOrEqual(2);
    expect(Math.abs(withIcon.head!.h - noIcon.head!.h)).toBeLessThanOrEqual(2);
  });
});
