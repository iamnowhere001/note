import { expect, test, type Page } from '@playwright/test';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { DOC_AI_COPY, DOC_DIGEST_COPY, DOC_DIGEST_INSERT_COPY, DOC_POLISH_COPY } from '../apps/web/src/design/docAiCopy.ts';
import { trackErrors, waitReady } from './helpers.ts';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
};

const ORIGINAL = '写下来只是开始，愿意回头看才算数。';
const REWRITTEN = '愿意回头看，才算真正读懂。';
const DIGEST_POINTS = ['先记下来只是开始', '愿意回头看才算数', '回看时补一句新理解'];

async function seedLlm(page: Page, opts: { noticeSeen?: boolean } = {}): Promise<void> {
  await page.addInitScript((seen: boolean) => {
    localStorage.setItem('note.llm.provider', 'deepseek');
    localStorage.setItem('note.llm.baseUrl', 'https://api.deepseek.com');
    localStorage.setItem('note.llm.model', 'deepseek-flash');
    localStorage.setItem('note.llm.apiKey', 'test-key');
    localStorage.setItem('note.llm.enabled', 'on');
    if (seen) localStorage.setItem('note.llm.notice.doc.v1', '1');
  }, Boolean(opts.noticeSeen));
}

function mockReply(body: string): string {
  if (body.includes('只输出改写后的正文本身')) return REWRITTEN;
  if (body.includes('提炼成 3–5 条要点')) return JSON.stringify({ points: DIGEST_POINTS });
  return 'ok';
}

async function mockChat(page: Page): Promise<string[]> {
  const bodies: string[] = [];
  await page.route('**/chat/completions', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS });
      return;
    }
    const body = request.postData() ?? '';
    bodies.push(body);
    await route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'mock-model', choices: [{ message: { role: 'assistant', content: mockReply(body) } }] }),
    });
  });
  return bodies;
}

/** 新建知识库 + 文档 → 进入编辑态写入一段正文（保持编辑态） */
async function openDocInEditor(page: Page, kbTitle: string, text: string): Promise<void> {
  await page.getByRole('button', { name: '知识库', exact: true }).click();
  await expect(page).toHaveURL(/#\/docs$/);
  await page.getByRole('button', { name: DOCS_COPY.docsNewKb }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(DOCS_COPY.docsKbNameLabel).fill(kbTitle);
  await dialog.getByRole('button', { name: DOCS_COPY.docsCreate }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
  await page.locator('.docs-rail-new').click();
  await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsNewDoc }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
  await expect(async () => {
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    await expect(page.locator('[data-docs-editor]')).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 15000 });
  await page.locator('.ProseMirror').click();
  await page.keyboard.type(text);
  await expect(page.locator('.ProseMirror')).toContainText(text);
}

async function pickPolishAction(page: Page, label: string): Promise<void> {
  await page.keyboard.press('Meta+a');
  const trigger = page.locator('.docs-selection-toolbar').getByRole('button', { name: DOC_POLISH_COPY.menuLabel });
  await expect(trigger).toBeVisible();
  await trigger.click();
  await page.getByRole('menu', { name: DOC_POLISH_COPY.menuLabel }).getByRole('menuitem', { name: label, exact: true }).click();
}

test.describe('文档选区润色 + 要点插入（M104-08）：diff 着色、确认才写入、可撤销', () => {
  test('选区润色：四动作菜单 → 首次预览取消零请求 → 确认后 diff 增删着色 → 替换入正文 → ⌘Z 撤回；Esc 放弃不改字', async ({ page }) => {
    const errors = trackErrors(page);
    await seedLlm(page);
    const bodies = await mockChat(page);
    await waitReady(page);
    await openDocInEditor(page, '润色库', ORIGINAL);

    // 选区浮条：「用大模型看这段」旁新增「用大模型改写」下拉，菜单四动作齐全
    await page.keyboard.press('Meta+a');
    const toolbar = page.locator('.docs-selection-toolbar');
    await expect(toolbar.getByRole('button', { name: DOC_AI_COPY.docAskTrigger })).toBeVisible();
    const trigger = toolbar.getByRole('button', { name: DOC_POLISH_COPY.menuLabel });
    await trigger.click();
    const menu = page.getByRole('menu', { name: DOC_POLISH_COPY.menuLabel });
    await expect(menu.getByRole('menuitem')).toHaveText([DOC_POLISH_COPY.polish, DOC_POLISH_COPY.condense, DOC_POLISH_COPY.expand, DOC_POLISH_COPY.rewrite]);
    await menu.getByRole('menuitem', { name: DOC_POLISH_COPY.polish, exact: true }).click();

    // 首次发送预览：发送对象 + 选区约 18 字；取消不发请求、不改正文、不记已读
    const panel = page.locator('.doc-polish-panel');
    await expect(panel).toBeVisible();
    await expect(panel.locator('.doc-ask-preview-title')).toContainText('润色');
    await expect(panel.locator('.doc-ask-preview-body')).toHaveText(DOC_POLISH_COPY.previewBody(ORIGINAL.length));
    expect(bodies).toHaveLength(0);
    await panel.locator('.doc-ask-preview-actions').getByRole('button', { name: DOC_AI_COPY.docAskPreviewCancel }).click();
    await expect(panel).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('note.llm.notice.doc.v1'))).toBeNull();
    await expect(page.locator('.ProseMirror')).toHaveText(ORIGINAL);

    // 再选一次：仍先预览 → 发送 → diff 增红删绿（inline 片段）→ 替换后才写正文
    await pickPolishAction(page, DOC_POLISH_COPY.polish);
    await expect(panel.locator('.doc-ask-preview')).toBeVisible();
    await panel.locator('.doc-ask-preview-actions').getByRole('button', { name: DOC_AI_COPY.docAskPreviewSend }).click();
    const diff = panel.locator('.doc-polish-diff');
    await expect(diff).toHaveClass(/is-inline/);
    await expect(diff.locator('.doc-polish-del').filter({ hasText: '写下来只是开始，' })).toHaveCount(1);
    await expect(diff.locator('.doc-polish-add').filter({ hasText: '真正读懂' })).toHaveCount(1);
    await expect(panel.locator('.doc-polish-replace')).toContainText(DOC_POLISH_COPY.replace);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain('润色得更通顺');
    expect(await page.evaluate(() => localStorage.getItem('note.llm.notice.doc.v1'))).toBe('1');
    // 未点替换前正文仍原样
    await expect(page.locator('.ProseMirror')).toHaveText(ORIGINAL);

    await panel.locator('.doc-polish-replace').click();
    await expect(panel).toHaveCount(0);
    await expect(page.locator('.ProseMirror')).toHaveText(REWRITTEN);

    // 替换走编辑器事务：⌘Z 可撤回原文
    await page.keyboard.press('Meta+z');
    await expect(page.locator('.ProseMirror')).toHaveText(ORIGINAL);

    // 已看预览：再选「精简」直接发请求；Esc 放弃不改正文、不写缓存
    await pickPolishAction(page, DOC_POLISH_COPY.condense);
    await expect(panel.locator('.doc-ask-preview')).toHaveCount(0);
    await expect(panel.locator('.doc-polish-diff')).toContainText('真正读懂');
    expect(bodies).toHaveLength(2);
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(page.locator('.ProseMirror')).toHaveText(ORIGINAL);
    expect(await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('note.doc.ai.v1.')))).toBe(false);

    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await expect(page.locator('.docs-paper')).toContainText(ORIGINAL);
    expect(errors).toEqual([]);
  });

  test('要点插入：预览 Markdown → 取消不写 → 确认进编辑态追加文末（事务可 ⌘Z）；关掉文档润色改写隐藏选区入口', async ({ page }) => {
    const errors = trackErrors(page);
    await seedLlm(page, { noticeSeen: true });
    await mockChat(page);
    await waitReady(page);
    await openDocInEditor(page, '插入库', ORIGINAL);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await expect(page.locator('.docs-paper')).toContainText(ORIGINAL);

    // 生成要点（跳过首次预览）→ 底部「插入到文末」→ 预览 Markdown 块
    await page.getByRole('button', { name: DOCS_COPY.docsMoreMenu }).click();
    await page.getByRole('menu').getByRole('menuitem', { name: DOC_DIGEST_COPY.menu }).click();
    const drawer = page.getByRole('dialog', { name: DOC_DIGEST_COPY.drawerLabel });
    await expect(drawer.locator('.doc-ask-points li')).toHaveCount(3);
    const insertZone = drawer.locator('.doc-ask-insert');
    await insertZone.getByRole('button', { name: DOC_DIGEST_INSERT_COPY.action }).click();
    await expect(insertZone.locator('.doc-ask-insert-title')).toHaveText(DOC_DIGEST_INSERT_COPY.previewTitle);
    await expect(insertZone.locator('.doc-ask-insert-body')).toContainText('## 文档要点');
    await expect(insertZone.locator('.doc-ask-insert-body')).toContainText('- 先记下来只是开始');
    await insertZone.getByRole('button', { name: DOC_DIGEST_INSERT_COPY.cancel }).click();
    await expect(insertZone.locator('.doc-ask-insert-body')).toHaveCount(0);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await expect(page.locator('.docs-paper')).not.toContainText('文档要点');

    // 确认插入：进入编辑态、文末追加（走事务）；⌘Z 可撤回，退出后阅读页仍是原文
    await insertZone.getByRole('button', { name: DOC_DIGEST_INSERT_COPY.action }).click();
    await insertZone.getByRole('button', { name: DOC_DIGEST_INSERT_COPY.confirm }).click();
    await expect(page.locator('[data-docs-editor]')).toBeVisible();
    const editor = page.locator('.ProseMirror');
    await expect(editor).toContainText('文档要点');
    await expect(editor).toContainText('先记下来只是开始');
    await expect(editor).toContainText('回看时补一句新理解');
    await expect(page.locator('.docs-append-notice')).toHaveText(DOC_DIGEST_INSERT_COPY.done);
    await page.keyboard.press('Meta+z');
    await expect(editor).not.toContainText('文档要点');
    await expect(editor).toContainText(ORIGINAL);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await expect(page.locator('.docs-paper')).not.toContainText('文档要点');

    // 再次插入并保留：退出编辑态后阅读页含标题与要点；刷新后仍在
    await page.getByRole('button', { name: DOCS_COPY.docsMoreMenu }).click();
    await page.getByRole('menu').getByRole('menuitem', { name: DOC_DIGEST_COPY.menu }).click();
    await insertZone.getByRole('button', { name: DOC_DIGEST_INSERT_COPY.action }).click();
    await insertZone.getByRole('button', { name: DOC_DIGEST_INSERT_COPY.confirm }).click();
    await expect(page.locator('.ProseMirror')).toContainText('文档要点');
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    await expect(page.locator('.docs-paper')).toContainText('文档要点');
    await expect(page.locator('.docs-paper')).toContainText('先记下来只是开始');

    // 关掉「文档润色改写」：刷新后选区浮条只留「用大模型看这段」，不渲染润色入口
    await page.evaluate(() => localStorage.setItem('note.llm.taskFlags', JSON.stringify({ 'doc.polish': false })));
    await page.reload();
    await page.waitForFunction(() => document.documentElement.dataset.noteStore !== undefined, undefined, { timeout: 20_000 });
    await expect(page.locator('.docs-paper')).toContainText('文档要点');
    await expect(async () => {
      await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
      await expect(page.locator('[data-docs-editor]')).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 15000 });
    await page.locator('.ProseMirror').click();
    await page.keyboard.press('Meta+a');
    const toolbar = page.locator('.docs-selection-toolbar');
    await expect(toolbar.getByRole('button', { name: DOC_AI_COPY.docAskTrigger })).toBeVisible();
    await expect(toolbar.getByRole('button', { name: DOC_POLISH_COPY.menuLabel })).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});