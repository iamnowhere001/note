import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { RELATED_PICK_COPY as RP } from '../apps/web/src/design/relatedAiCopy.ts';
import { TAG_SUGGEST_COPY as TS } from '../apps/web/src/design/tagSuggestCopy.ts';
import { sendNote, waitReady } from './helpers.ts';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, x-api-key, anthropic-version',
  'access-control-allow-methods': 'POST, OPTIONS',
};

const A = '#读书 读《卡片笔记写作法》：记下来只是开始，愿意回头看才算数。';
const B = '#读书 《卡片笔记写作法》的回顾：把新笔记和旧笔记连起来，愿意回头看才算数。';
const C = '#产品 #生活 本地优先意味着点发送就先落库，东湖骑车的风更舒服。';

async function seedLlm(page: Page, task: 'related' | 'tags'): Promise<void> {
  await page.addInitScript((which: string) => {
    localStorage.setItem('note.llm.provider', 'deepseek');
    localStorage.setItem('note.llm.baseUrl', 'https://api.deepseek.com');
    localStorage.setItem('note.llm.model', 'deepseek-flash');
    localStorage.setItem('note.llm.apiKey', 'test-key');
    localStorage.setItem('note.llm.enabled', 'on');
    if (which === 'both') {
      localStorage.setItem('note.llm.notice.related.v1', '1');
      localStorage.setItem('note.llm.notice.tags.v1', '1');
    }
  }, task);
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
    let content = 'ok';
    if (body.includes('候选笔记（id 只能从这里选）')) {
      const id = /id=([^：\s\\"]+)/.exec(body)?.[1] ?? 'missing';
      content = JSON.stringify({ picks: [{ id, reason: '都写到回头看' }] });
    } else if (body.includes('已有标签：')) {
      const raw = /已有标签：([^"\\]+)/.exec(body)?.[1] ?? '';
      const tags = raw.trim().split('、').filter((t) => t.length > 0);
      content = JSON.stringify({ tags: tags.slice(0, 2) });
    }
    await route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: 'mock-model',
        choices: [{ message: { content } }],
        usage: { prompt_tokens: 320, completion_tokens: 48, total_tokens: 368 },
      }),
    });
  });
  return bodies;
}

async function seedNotes(page: Page): Promise<void> {
  await waitReady(page);
  await sendNote(page, A);
  await sendNote(page, B);
  await sendNote(page, C);
}

async function openRelatedFor(page: Page, text: string): Promise<void> {
  const card = page.locator('.memo-item').filter({ hasText: text });
  await card.hover();
  await card.getByRole('button', { name: COPY.relatedButton }).click();
  await expect(page.getByRole('dialog', { name: COPY.relatedDialogTitle })).toBeVisible();
}

async function reloadReady(page: Page): Promise<void> {
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.noteStore !== undefined, undefined, { timeout: 20_000 });
  await page.locator('.memo-item').first().waitFor({ state: 'visible', timeout: 20_000 });
}

async function openCardMenu(page: Page, text: string) {
  const card = page.locator('.memo-item').filter({ hasText: text });
  await card.hover();
  await card.getByRole('button', { name: COPY.cardMenu }).click();
  const menu = page.getByRole('menu', { name: COPY.cardMenu });
  await expect(menu).toBeVisible();
  return menu;
}

test.describe('联想 AI 能力（M104-09）：相关挑选 + 标签建议', () => {
  test('相关挑选：首次预览可取消，确认后重排右栏并标理由，切回本机排序，命中缓存不再请求，开关关入口消失', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await seedLlm(page, 'related');
    const bodies = await mockChat(page);
    await seedNotes(page);

    await openRelatedFor(page, '记下来只是开始');
    const dialog = page.getByRole('dialog', { name: COPY.relatedDialogTitle });
    const pane = dialog.locator('.related-pane.is-related');
    const trigger = pane.locator('.related-pick-btn');
    await expect(trigger).toHaveText(RP.trigger);
    await expect(pane.locator('.memo-item')).toHaveCount(1);
    const itemText = await pane.locator('.memo-item').first().innerText();

    // 首次发送先出预览：发送对象 + 候选条数 + 字数；取消零请求、不记已读、不重排
    await trigger.click();
    const panel = pane.locator('.related-pick-panel');
    await expect(panel.locator('.related-pick-panel-title')).toContainText(RP.previewTitle('DeepSeek', 'deepseek-flash'));
    await expect(panel.locator('.related-pick-panel-body')).toHaveText(/^这条笔记与 1 条候选的摘要（约 \d+ 字）$/);
    expect(bodies).toHaveLength(0);
    await panel.getByRole('button', { name: RP.previewCancel }).click();
    await expect(panel).toHaveCount(0);
    await expect(pane.locator('.related-pick-badge')).toHaveCount(0);
    await expect(pane.locator('.memo-ai-reason')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('note.llm.notice.related.v1'))).toBeNull();

    // 确认发送：请求带当前笔记与候选 id，出站标明「只当资料」；右栏换为 AI 排序并附理由
    await trigger.click();
    await panel.getByRole('button', { name: RP.previewSend }).click();
    await expect(pane.locator('.related-pick-badge')).toHaveText(RP.badge);
    await expect(pane.locator('.related-pick-model')).toHaveText('mock-model');
    await expect(trigger).toHaveText(RP.backLocal);
    await expect(pane.locator('.memo-item')).toHaveCount(1);
    await expect(pane.locator('.memo-ai-reason')).toHaveText('都写到回头看');
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain('候选笔记（id 只能从这里选）');
    expect(bodies[0]).toContain('只当资料');
    expect(bodies[0]).toContain('愿意回头看才算数');
    expect(await page.evaluate(() => localStorage.getItem('note.llm.notice.related.v1'))).toBe('1');
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('note.related.ai.v1.')).length)).toBe(1);

    // 切回本机排序：理由与徽标消失，列表与原先一致
    await trigger.click();
    await expect(pane.locator('.related-pick-badge')).toHaveCount(0);
    await expect(pane.locator('.memo-ai-reason')).toHaveCount(0);
    await expect(trigger).toHaveText(RP.trigger);
    expect(await pane.locator('.memo-item').first().innerText()).toBe(itemText);

    // 再挑一次：命中缓存直接重排，不再发请求、不再弹预览
    await trigger.click();
    await expect(pane.locator('.related-pick-badge')).toHaveText(RP.badge);
    await expect(pane.locator('.memo-ai-reason')).toHaveText('都写到回头看');
    expect(bodies).toHaveLength(1);

    // 关闭弹窗后关掉「相关挑选」开关并刷新：入口完全不渲染，只剩按相关度排序提示
    await page.keyboard.press('Escape');
    await page.evaluate(() => localStorage.setItem('note.llm.taskFlags', JSON.stringify({ 'related.pick': false })));
    await reloadReady(page);
    await openRelatedFor(page, '记下来只是开始');
    const pane2 = page.getByRole('dialog', { name: COPY.relatedDialogTitle }).locator('.related-pane.is-related');
    await expect(pane2.locator('.related-pick-btn')).toHaveCount(0);
    await expect(pane2.locator('.related-pick-badge')).toHaveCount(0);
    await expect(pane2.locator('.related-sort-hint')).toHaveText(COPY.relatedSortHint);
    expect(errors).toEqual([]);
  });

  test('标签建议：菜单入口按开关出现，首次预览可取消，chip 只来自已有标签，点后才加且可整批撤销，开关关入口消失', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await seedLlm(page, 'tags');
    const bodies = await mockChat(page);
    await seedNotes(page);

    // 卡片「…」菜单出现「建议标签」
    const menu = await openCardMenu(page, '记下来只是开始');
    await expect(menu.getByRole('menuitem', { name: TS.menu })).toBeVisible();
    await menu.getByRole('menuitem', { name: TS.menu }).click();
    const panel = page.getByRole('dialog', { name: TS.dialogLabel });
    await expect(panel).toBeVisible();

    // 首次发送先预览：发送对象 + 已有标签数 + 字数；取消零请求、不记已读
    await expect(panel.locator('.tag-suggest-preview-title')).toContainText(TS.previewTitle('DeepSeek', 'deepseek-flash'));
    await expect(panel.locator('.tag-suggest-preview-body')).toContainText('2 个已有标签');
    await expect(panel.locator('.tag-suggest-chip')).toHaveCount(0);
    expect(bodies).toHaveLength(0);
    await panel.getByRole('button', { name: TS.previewCancel }).click();
    await expect(panel).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('note.llm.notice.tags.v1'))).toBeNull();

    // 确认后请求：已有标签排除笔记里已写上的「读书」，出站带已有标签与只当资料/不新造约束
    const menu2 = await openCardMenu(page, '记下来只是开始');
    await menu2.getByRole('menuitem', { name: TS.menu }).click();
    const panel2 = page.getByRole('dialog', { name: TS.dialogLabel });
    await panel2.getByRole('button', { name: TS.previewSend }).click();
    const chips = panel2.locator('.tag-suggest-chip');
    await expect(chips).toHaveCount(2);
    await expect(chips.nth(0)).toContainText('产品');
    await expect(chips.nth(1)).toContainText('生活');
    await expect(panel2.locator('.tag-suggest-hint')).toHaveText(TS.hint);
    await expect(panel2.locator('.tag-suggest-model')).toHaveText('mock-model');
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain('不新造标签');
    expect(bodies[0]).toContain('只当资料');
    const tagsPrompt = (JSON.parse(bodies[0]!) as { messages: Array<{ content: string }> }).messages.map((m) => m.content).join('\n');
    const tagLine = /已有标签：([^\n]+)/.exec(tagsPrompt)?.[1] ?? '';
    expect(tagLine.split('、').sort()).toEqual(['产品', '生活'].sort());
    expect(tagLine).not.toContain('读书');
    expect(await page.evaluate(() => localStorage.getItem('note.llm.notice.tags.v1'))).toBe('1');

    // 点 chip 才加到卡片：走既有批量加标签提示（可整批撤销）；点过的 chip 标「已加上」且不重复请求
    await chips.nth(0).click();
    await expect(chips.nth(0)).toBeDisabled();
    await expect(chips.nth(0)).toContainText(TS.added);
    await expect(page.locator('.toast')).toContainText('已为 1 条笔记添加 #产品');
    expect(bodies).toHaveLength(1);
    await page.keyboard.press('Escape');
    await expect(panel2).toHaveCount(0);
    const card = page.locator('.memo-item').filter({ hasText: '记下来只是开始' });
    await expect(card.locator('.tag-inline')).toHaveText(['#读书', '#产品']);

    // 撤销：标签移除
    await page.getByRole('button', { name: COPY.undo }).click();
    await expect(card.locator('.tag-inline')).toHaveCount(1);
    await expect(card.locator('.tag-inline')).toHaveText('#读书');

    // 再打开：已看预览，直接请求且不写缓存
    const menu3 = await openCardMenu(page, '记下来只是开始');
    await menu3.getByRole('menuitem', { name: TS.menu }).click();
    const panel3 = page.getByRole('dialog', { name: TS.dialogLabel });
    await expect(panel3.locator('.tag-suggest-chip')).toHaveCount(2);
    expect(bodies).toHaveLength(2);
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('tag.suggest')).length)).toBe(0);
    await page.keyboard.press('Escape');

    // 关掉「标签建议」开关并刷新：菜单里不再出现入口
    await page.evaluate(() => localStorage.setItem('note.llm.taskFlags', JSON.stringify({ 'tag.suggest': false })));
    await reloadReady(page);
    const menu4 = await openCardMenu(page, '记下来只是开始');
    await expect(menu4.getByRole('menuitem', { name: TS.menu })).toHaveCount(0);
    await expect(menu4.getByRole('menuitem', { name: COPY.edit })).toBeVisible();
    await page.keyboard.press('Escape');
    expect(errors).toEqual([]);
  });
});
