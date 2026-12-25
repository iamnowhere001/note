import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { makeNote, trackErrors, waitReady } from './helpers.ts';

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const NOW = 1_760_000_000_000;

function kb() {
  return {
    id: 'kb1',
    title: '引用测试库',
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

function doc(id: string, title: string, content: string, sortOrder = 0) {
  return {
    id,
    kbId: 'kb1',
    parentId: null,
    title,
    content,
    icon: null,
    sortOrder,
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
  putNote(n: unknown): void;
  putKb(k: unknown): void;
  putDoc(d: unknown): void;
  getDoc(id: string): { content: string; title: string } | null;
  getKb(id: string): unknown;
}

async function seed(page: Page, data: { notes: unknown[]; kb: unknown; docs: unknown[] }) {
  await page.evaluate((payload) => {
    const store = (window as unknown as { __noteTest?: { store: SeedStore } }).__noteTest?.store;
    if (!store) throw new Error('store missing');
    for (const n of payload.notes) store.putNote(n);
    store.putKb(payload.kb);
    for (const d of payload.docs) store.putDoc(d);
  }, data);
  await page.waitForTimeout(200);
}

async function openDoc(page: Page, docId: string): Promise<void> {
  await page.evaluate((id) => {
    location.hash = `#/docs/kb1/${id}`;
  }, docId);
  await expect(page.locator('.docs-paper')).toBeVisible();
}

async function enterEdit(page: Page): Promise<void> {
  await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
  await expect(page.locator('[data-docs-editor]')).toBeVisible();
  await expect(page.locator('.ProseMirror')).toBeVisible();
  await page.waitForTimeout(300);
}

async function docContent(page: Page, id: string): Promise<string> {
  return page.evaluate((docId) => {
    const store = (window as unknown as { __noteTest?: { store: SeedStore } }).__noteTest!.store;
    return store.getDoc(docId)?.content ?? '';
  }, id);
}

test.describe('编辑态引用与内链（M88-04）', () => {
  test('卡片引用胶囊 / 嵌入摘要 / 内链与缺失弱态、点击口径、编辑往返保源', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const notes = [
      makeNote('n1', '#标签 卡片一摘要内容', NOW),
      makeNote('n2', '卡片二嵌入摘要内容', NOW + 1),
      makeNote('n-del', '已删除卡片', NOW + 2),
    ];
    notes[2] = { ...notes[2]!, deletedAt: NOW + 5 };
    const original = [
      '第一段无引用。',
      '',
      '[卡片摘要词](note:n1)',
      '',
      '![嵌入标题](note:n2)',
      '',
      '![缺失嵌入](note:n-missing)',
      '',
      '[目标文档](doc:doc2)',
      '',
      '[失效文档](doc:missing-doc)',
      '',
      '[缺失卡片](note:n-del)',
      '',
    ].join('\n');
    await seed(page, { notes, kb: kb(), docs: [doc('doc1', '主文档', original, 0), doc('doc2', '目标文档', '目标正文内容', 1)] });
    await openDoc(page, 'doc1');
    await enterEdit(page);
    const pm = page.locator('.ProseMirror');

    await expect(pm.locator('.docs-note-ref', { hasText: '卡片摘要词' })).toHaveCount(1);
    await expect(pm.locator('.docs-note-ref.is-missing', { hasText: '缺失卡片' })).toHaveCount(1);
    await expect(pm.locator('.docs-note-ref-hint', { hasText: DOCS_COPY.noteRefDeleted })).toHaveCount(1);
    const embeds = pm.locator('.docs-note-embed-node');
    await expect(embeds).toHaveCount(2);
    await expect(embeds.nth(0).locator('.docs-note-embed')).toContainText('卡片二嵌入摘要内容');
    await expect(embeds.nth(1).locator('.docs-note-embed.is-missing')).toContainText(DOCS_COPY.noteCardDeleted);
    await expect(pm.locator('.docs-doc-link', { hasText: '目标文档' })).toHaveCount(1);
    await expect(pm.locator('.docs-doc-link', { hasText: '目标文档' })).toHaveAttribute('title', '目标文档');
    await expect(pm.locator('.docs-doc-link.is-broken', { hasText: '失效文档' })).toHaveCount(1);

    // 点嵌入卡片只选块不跳转；普通点击内链不跳转
    await embeds.nth(0).click();
    await expect(embeds.nth(0)).toHaveClass(/is-selected/);
    await expect(page.locator('.docs-selection-toolbar')).toHaveCount(0);
    await expect(page).toHaveURL(/#\/docs\/kb1\/doc1$/);
    await pm.locator('.docs-doc-link', { hasText: '目标文档' }).click();
    await expect(page).toHaveURL(/#\/docs\/kb1\/doc1$/);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(1);

    // 在文末追加普通内容并保存：无关引用源文本逐字保留
    await pm.locator(':scope > p').last().click();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('尾部新增');
    await page.waitForTimeout(800);
    const saved = await docContent(page, 'doc1');
    for (const line of ['[卡片摘要词](note:n1)', '![嵌入标题](note:n2)', '![缺失嵌入](note:n-missing)', '[目标文档](doc:doc2)', '[失效文档](doc:missing-doc)', '[缺失卡片](note:n-del)']) {
      expect(saved).toContain(line);
    }
    expect(saved).toContain('尾部新增');
    expect(saved).toContain('第一段无引用。');

    await page.getByRole('button', { name: DOCS_COPY.docsSourceMode, exact: true }).click();
    const cm = page.locator('.cm-content');
    await expect(cm).toContainText('[卡片摘要词](note:n1)');
    await expect(cm).toContainText('![嵌入标题](note:n2)');
    await page.getByRole('button', { name: DOCS_COPY.docsWysiwygMode, exact: true }).click();
    await expect(pm).toBeVisible();
    await page.waitForTimeout(300);
    const a11y = await new AxeBuilder({ page }).analyze();
    expect(
      a11y.violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => `${v.id}: ${v.help}`),
    ).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('内链 ⌘/Ctrl+点击跳转目标文档，普通点击不跳', async ({ page }) => {
    await waitReady(page);
    await seed(page, {
      notes: [],
      kb: kb(),
      docs: [doc('doc1', '主文档', '见 [目标文档](doc:doc2) 链接。', 0), doc('doc2', '目标文档', '目标正文内容', 1)],
    });
    await openDoc(page, 'doc1');
    await enterEdit(page);
    const link = page.locator('.ProseMirror .docs-doc-link', { hasText: '目标文档' });
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(/#\/docs\/kb1\/doc1$/);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(1);
    await link.click({ modifiers: [MOD] });
    await expect(page).toHaveURL(/#\/docs\/kb1\/doc2$/);
    await expect(page.locator('.docs-paper')).toContainText('目标正文内容');
  });

  test('斜杠菜单三项打开本机选择器：最多 8 条、过滤 / 键盘上下与 Enter、Esc 关闭、插入源文本正确', async ({ page }) => {
    await waitReady(page);
    const notes = Array.from({ length: 10 }, (_, i) => {
      if (i === 6) return makeNote('n7', '特别关键词七号 卡片内容', NOW + i);
      if (i === 7) return makeNote('n8', '嵌入目标 卡片内容', NOW + i);
      return makeNote(`n${i + 1}`, `普通卡片 ${i + 1}`, NOW + i);
    });
    notes.push(makeNote('nA', '共同关键词甲卡片', NOW + 20), makeNote('nB', '共同关键词乙卡片', NOW + 21));
    await seed(page, { notes, kb: kb(), docs: [doc('doc1', '主文档', '', 0), doc('doc2', '目标文档', '目标正文', 1)] });
    await openDoc(page, 'doc1');
    await enterEdit(page);
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('/引用卡片');
    const slash = page.locator('.docs-slash-menu');
    await expect(slash.getByRole('option', { name: DOCS_COPY.docsSlashNoteRef })).toBeVisible();
    await page.keyboard.press('Enter');

    const picker = page.locator('.docs-ref-picker');
    await expect(picker).toBeVisible();
    await expect(picker).toHaveAttribute('aria-label', DOCS_COPY.docsRefPickerNoteRefLabel);
    await expect(picker.getByRole('option')).toHaveCount(8);
    const input = picker.getByRole('searchbox');
    await input.fill('特别关键词七号');
    await expect(picker.getByRole('option')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await expect(picker).toHaveCount(0);
    await expect(pm.locator('.docs-note-ref', { hasText: '特别关键词七号 卡片内容' })).toHaveCount(1);

    // Esc 关闭选择器不退出编辑
    await page.keyboard.press('Enter');
    await page.keyboard.type('/引用卡片');
    await page.keyboard.press('Enter');
    await expect(picker).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(picker).toHaveCount(0);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(1);

    // 键盘上下：两个匹配，↓ 选第二项，Enter 插入第二项
    await page.keyboard.type('/引用卡片');
    await page.keyboard.press('Enter');
    await expect(picker).toBeVisible();
    await input.fill('共同关键词');
    const opts = picker.getByRole('option');
    await expect(opts).toHaveCount(2);
    const secondLabel = await opts.nth(1).innerText();
    await page.keyboard.press('ArrowDown');
    await expect(opts.nth(1)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Enter');
    await expect(picker).toHaveCount(0);
    await expect(pm.locator('.docs-note-ref', { hasText: secondLabel })).toHaveCount(1);

    // 嵌入卡片
    await page.keyboard.press('Enter');
    await page.keyboard.type('/嵌入');
    await page.keyboard.press('Enter');
    await expect(picker).toHaveAttribute('aria-label', DOCS_COPY.docsRefPickerNoteEmbedLabel);
    await input.fill('嵌入目标');
    await page.keyboard.press('Enter');
    await expect(picker).toHaveCount(0);
    await expect(pm.locator('.docs-note-embed-node .docs-note-embed')).toContainText('嵌入目标 卡片内容');

    // 文档链接
    await page.keyboard.press('Enter');
    await page.keyboard.type('/文档链接');
    await page.keyboard.press('Enter');
    await expect(picker).toHaveAttribute('aria-label', DOCS_COPY.docsRefPickerDocLabel);
    await expect(picker.getByRole('option', { name: '目标文档' })).toBeVisible();
    await input.fill('目标文档');
    await expect(picker.getByRole('option')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await expect(picker).toHaveCount(0);
    await expect(pm.locator('.docs-doc-link', { hasText: '目标文档' })).toHaveCount(1);

    await page.waitForTimeout(800);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    const saved = await docContent(page, 'doc1');
    expect(saved).toContain('[特别关键词七号 卡片内容](note:n7)');
    expect(saved).toMatch(new RegExp(`!\\[嵌入目标 卡片内容\\]\\(note:n8\\)`));
    expect(saved).toContain('[目标文档](doc:doc2)');
  });
});
