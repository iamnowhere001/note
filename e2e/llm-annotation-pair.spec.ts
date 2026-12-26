import { expect, test, type Browser, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { SEND_KEY, sendNote, waitReady } from './helpers.ts';

const A = '#读书 读《卡片笔记写作法》：记下来只是开始，愿意回头看才算数。';
const B = '#读书 《卡片笔记写作法》的回顾：把新笔记和旧笔记连起来，愿意回头看才算数。';
const D = '#读书 《卡片笔记写作法》的练习：把新笔记和旧笔记连起来，愿意回头看才算数。再记一条。';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
};

async function setupLlm(page: Page, replies: string[]): Promise<string[]> {
  await page.addInitScript(() => {
    if (!localStorage.getItem('note.llm.apiKey')) {
      localStorage.setItem('note.llm.enabled', 'on');
      localStorage.setItem('note.llm.provider', 'deepseek');
      localStorage.setItem('note.llm.baseUrl', 'https://api.deepseek.com');
      localStorage.setItem('note.llm.model', 'deepseek-flash');
      localStorage.setItem('note.llm.apiKey', 'test-key');
    }
  });
  const bodies: string[] = [];
  await page.route('**/chat/completions', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS });
      return;
    }
    const index = bodies.length;
    bodies.push(request.postData() ?? '');
    const content = replies[Math.min(index, replies.length - 1)] ?? '无';
    await route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'mock-model', choices: [{ message: { content } }] }),
    });
  });
  return bodies;
}

async function seedPair(page: Page): Promise<void> {
  await waitReady(page);
  await sendNote(page, A);
  await sendNote(page, B);
  await sendNote(page, D);
}

async function openRelated(page: Page, text: string): Promise<void> {
  const card = page.locator('.memo-item').filter({ hasText: text }).first();
  await card.hover();
  await card.getByRole('button', { name: COPY.relatedButton }).click();
  await expect(page.getByRole('dialog', { name: COPY.relatedDialogTitle })).toBeVisible();
}

const annotKeys = (page: Page) =>
  page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('note.annot.v3.')));

test.describe('AI 批注 · 对读（ADR-0033 · M56-01）', () => {
  test('关闭 AI 增强：相关笔记弹窗右栏不出现「对读批注」入口', async ({ page }) => {
    await seedPair(page);
    await openRelated(page, '记下来只是开始');
    const related = page.locator('.related-pane.is-related');
    await expect(related.locator('.memo-item')).toHaveCount(2);
    await expect(related.getByRole('button', { name: COPY.annotPair })).toHaveCount(0);
    await expect(page.locator('.related-annot')).toHaveCount(0);
  });

  test('右栏选一条相关卡对读：只发两条卡 + 共同标签 + 相关度，预览后展开、收起再看命中缓存', async ({ page }) => {
    const bodies = await setupLlm(page, ['这两段话哪里互相拉扯？']);
    await seedPair(page);
    await openRelated(page, '记下来只是开始');
    const dialog = page.getByRole('dialog', { name: COPY.relatedDialogTitle });
    const current = dialog.locator('.related-pane.is-current');
    const related = dialog.locator('.related-pane.is-related');
    const target = related.locator('.memo-item').filter({ hasText: '的回顾：' });
    await target.getByRole('button', { name: COPY.annotPair }).click();

    const annot = current.locator('.related-annot');
    await expect(annot.locator('.related-annot-lead')).toContainText('与「《卡片笔记写作法》的回顾：');
    await expect(annot.locator('.annot-preview-title')).toContainText('会发送给 DeepSeek（deepseek-flash）：');
    await expect(annot.locator('.annot-preview-body')).toContainText(/这条笔记（约 \d+ 字）、另一条笔记（约 \d+ 字）、共同标签 1 个、相关度 \d+%/);
    expect(bodies).toHaveLength(0);

    await annot.getByRole('button', { name: COPY.annotPreviewSend }).click();
    await expect(annot.locator('.annot-text')).toHaveText('这两段话哪里互相拉扯？');
    await expect(annot.locator('.annot-model')).toHaveText('mock-model');
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain('只做「对读」');
    expect(bodies[0]).not.toContain('【追问】');
    expect(bodies[0]).toContain('记下来只是开始');
    expect(bodies[0]).toContain('的回顾：把新笔记和旧笔记连起来');
    expect(bodies[0]).not.toContain('的练习：');
    expect(bodies[0]).toContain('共同标签：#读书');
    expect(bodies[0]).toMatch(/相关度：\d+%/);

    const keys = await annotKeys(page);
    expect(keys).toHaveLength(1);
    expect(keys[0]).toMatch(/^note\.annot\.v3\.pair\./);

    // 收起后再次点同一条相关卡：直接显示缓存，不重复请求
    await annot.getByRole('button', { name: COPY.collapse }).click();
    await expect(current.locator('.related-annot')).toHaveCount(0);
    await target.getByRole('button', { name: COPY.annotPair }).click();
    await expect(current.locator('.related-annot .annot-text')).toHaveText('这两段话哪里互相拉扯？');
    expect(bodies).toHaveLength(1);
    expect(await annotKeys(page)).toHaveLength(1);

    // 换另一条相关卡：不展示上一对的对读批注；首次预览已确认过，这次直接为新对发起一次
    const other = related.locator('.memo-item').filter({ hasText: '的练习：' });
    await other.getByRole('button', { name: COPY.annotPair }).click();
    await expect(current.locator('.related-annot .related-annot-lead')).toContainText('与「《卡片笔记写作法》的练习：');
    await expect(current.locator('.related-annot .annot-text')).toHaveText('这两段话哪里互相拉扯？');
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toContain('的练习：把新笔记和旧笔记连起来');
    expect(await annotKeys(page)).toHaveLength(2);
  });

  test('保存编辑后收起对读批注不再自动请求；切换当前笔记后收起复位', async ({ page }) => {
    const bodies = await setupLlm(page, ['这两段话哪里互相拉扯？']);
    await seedPair(page);
    await openRelated(page, '记下来只是开始');
    const dialog = page.getByRole('dialog', { name: COPY.relatedDialogTitle });
    const current = dialog.locator('.related-pane.is-current');
    await dialog.locator('.related-pane.is-related .memo-item').filter({ hasText: '的回顾：' }).getByRole('button', { name: COPY.annotPair }).click();
    await current.locator('.related-annot').getByRole('button', { name: COPY.annotPreviewSend }).click();
    await expect(current.locator('.related-annot .annot-text')).toHaveText('这两段话哪里互相拉扯？');
    expect(bodies).toHaveLength(1);

    // 保存编辑后正文变化：批注收起，后台不自动再发一次请求
    await current.locator('.memo-body').dblclick();
    const editor = dialog.locator('[aria-label="编辑笔记"][contenteditable]');
    await editor.fill('#读书 读《卡片笔记写作法》：记下来只是开始，愿意回头看才算数。今天补一句。');
    await editor.press(SEND_KEY);
    await expect(current.locator('.related-annot')).toHaveCount(0);
    await page.waitForTimeout(200);
    expect(bodies).toHaveLength(1);

    // 重新打开后切换当前笔记（看看它想起了谁）：对读批注收起复位
    await dialog.locator('.related-pane.is-related .memo-item').filter({ hasText: '的回顾：' }).getByRole('button', { name: COPY.annotPair }).click();
    await expect(current.locator('.related-annot')).toHaveCount(1);
    const promote = dialog.locator('.related-pane.is-related .memo-item').filter({ hasText: '的回顾：' }).getByRole('button', { name: COPY.relatedPromote });
    await promote.click();
    await expect(current.locator('.related-annot')).toHaveCount(0);
  });

  test('390px 窄屏：在相关笔记页签点「对读批注」自动切回本笔记页签并显示批注区', async ({ browser }: { browser: Browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await setupLlm(page, ['无']);
    await seedPair(page);
    await openRelated(page, '记下来只是开始');
    const dialog = page.getByRole('dialog', { name: COPY.relatedDialogTitle });
    await dialog.getByRole('button', { name: new RegExp(COPY.relatedPaneRelated) }).click();
    const target = dialog.locator('.related-pane.is-related .memo-item').filter({ hasText: '的回顾：' });
    await target.getByRole('button', { name: COPY.annotPair }).click();
    await expect(dialog.locator('.related-tab').first()).toHaveAttribute('aria-pressed', 'true');
    const annot = dialog.locator('.related-pane.is-current .related-annot');
    await expect(annot).toBeVisible();
    await expect(annot.locator('.annot-preview-title')).toContainText('会发送给 DeepSeek');
    await ctx.close();
  });
});