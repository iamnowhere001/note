import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { sendNote, trackErrors, waitReady } from './helpers.ts';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
};

async function seedLlm(page: Page, apiKey = 'sk-test-key7c1d') {
  await page.addInitScript((key) => {
    if (!localStorage.getItem('note.llm.apiKey')) {
      localStorage.setItem('note.llm.provider', 'deepseek');
      localStorage.setItem('note.llm.baseUrl', 'https://api.deepseek.com');
      localStorage.setItem('note.llm.model', 'deepseek-flash');
      localStorage.setItem('note.llm.apiKey', key);
      localStorage.setItem('note.llm.enabled', 'on');
    }
  }, apiKey);
}

async function mockChatEndpoint(
  page: Page,
  reply: string,
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number } | null = {
    prompt_tokens: 320,
    completion_tokens: 48,
    total_tokens: 368,
  },
): Promise<string[]> {
  const bodies: string[] = [];
  await page.route('**/chat/completions', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS });
      return;
    }
    bodies.push(request.postData() ?? '');
    const payload: Record<string, unknown> = {
      model: 'mock-model',
      choices: [{ message: { content: reply } }],
    };
    if (usage) payload.usage = usage;
    await route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
  });
  return bodies;
}

async function openSmartSettings(page: Page) {
  await page.evaluate(() => {
    location.hash = '#/settings';
  });
  const dialog = page.getByRole('dialog', { name: '设置' });
  await dialog.locator('.settings-rail').getByRole('button', { name: '智能', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'AI 配置' })).toBeVisible();
  return dialog;
}

test.describe('设置 › 智能 · 功能开关、配置摘要与缓存用量（M104-04）', () => {
  test('配置摘要与展开：有效且开启收成一行，测试状态刷新后仍在，改坏配置自动展开并标待完成', async ({ page }) => {
    const errors = trackErrors(page);
    await seedLlm(page);
    await mockChatEndpoint(page, '连接正常');
    await waitReady(page);
    const dialog = await openSmartSettings(page);
    const pane = dialog.locator('#settings-pane');
    const summary = pane.locator('.llm-summary');

    await expect(summary).toBeVisible();
    await expect(summary).toContainText('DeepSeek');
    await expect(summary).toContainText('deepseek-flash');
    await expect(summary).toContainText('••••••••7c1d');
    await expect(summary).toContainText('尚未测试连接');
    await expect(pane.locator('#llm-model')).toHaveCount(0);
    await expect(pane.getByRole('button', { name: '测试连接' })).toHaveCount(0);

    // 修改配置：回到表单，测试连接后收起显示连接状态
    await summary.getByRole('button', { name: '修改配置' }).click();
    await expect(pane.locator('#llm-model')).toHaveValue('deepseek-flash');
    await pane.getByRole('button', { name: '测试连接' }).click();
    await expect(pane.locator('.llm-feedback')).toContainText('连接正常：mock-model');
    await pane.getByRole('button', { name: '收起配置' }).click();
    await expect(summary).toContainText(/连接正常 · /);
    await expect(summary).not.toContainText('尚未测试连接');

    // 连接状态只存本机：刷新后摘要仍直接显示上次结果
    await page.reload();
    await waitReady(page);
    const dialog2 = await openSmartSettings(page);
    const pane2 = dialog2.locator('#settings-pane');
    const summary2 = pane2.locator('.llm-summary');
    await expect(summary2).toContainText('DeepSeek');
    await expect(summary2).toContainText(/连接正常 · /);

    // 改坏配置（清空模型）：摘要消失、状态胶囊变「待完成配置」并指出缺项
    await summary2.getByRole('button', { name: '修改配置' }).click();
    await pane2.locator('#llm-model').fill('');
    await expect(pane2.locator('.llm-state')).toHaveText('待完成配置');
    await expect(pane2.locator('.llm-summary')).toHaveCount(0);
    await expect(pane2.locator('.llm-enable-hint')).toContainText('还差：模型');
    await expect(pane2.locator('.llm-field-error')).toBeVisible();
    await expect(pane2.getByRole('button', { name: '收起配置' })).toHaveCount(0);

    // 恢复模型后回到已开启，但上次连接状态已随配置变更失效
    await pane2.locator('.llm-model-quick').getByRole('button', { name: 'deepseek-flash', exact: true }).click();
    await expect(pane2.locator('.llm-state')).toHaveText('已开启');
    await pane2.getByRole('button', { name: '收起配置' }).click();
    await expect(pane2.locator('.llm-summary')).toContainText('尚未测试连接');

    const axe = await new AxeBuilder({ page }).include('.llm-summary').include('.llm-summary-edit').analyze();
    const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious, JSON.stringify(serious.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })))).toEqual(
      [],
    );
    expect(errors).toEqual([]);
  });

  test('AI 功能开关：关闭某项隐藏正式入口、缓存保留并标已关闭，重开恢复已有缓存；刷新仍生效', async ({ page }) => {
    const errors = trackErrors(page);
    await seedLlm(page, 'test-key');
    const bodies = await mockChatEndpoint(page, '这条笔记里最想回头补上哪一步？', {
      prompt_tokens: 40,
      completion_tokens: 10,
      total_tokens: 50,
    });
    await waitReady(page);
    await sendNote(page, '#读书 开关门控：今天整理旧笔记，发现自己总是先收藏再读，很少回头整理。');
    const card = page.locator('.memo-item').first();
    await card.getByRole('button', { name: COPY.cardMenu }).click();
    await page.getByRole('menu', { name: COPY.cardMenu }).getByRole('menuitem', { name: COPY.annotAsk }).click();
    const annot = card.locator('.annot');
    await annot.getByRole('button', { name: COPY.annotPreviewSend }).click();
    await expect(annot.locator('.annot-text')).toHaveText('这条笔记里最想回头补上哪一步？');
    expect(bodies).toHaveLength(1);
    const cacheCount = () =>
      page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('note.annot.v3.')).length);
    expect(await cacheCount()).toBe(1);
    await annot.getByRole('button', { name: COPY.collapse }).click();

    // 功能分组：已注册任务逐项一行、层标签 4 旁注 + 6 洞见 + 1 起草（M104-09 起含相关挑选、标签建议与本周一页），默认全开
    const dialog = await openSmartSettings(page);
    const pane = dialog.locator('#settings-pane');
    const featureGroup = pane.locator('.settings-group').filter({ hasText: 'AI 功能' });
    await expect(featureGroup.locator('.llm-feature-row')).toHaveCount(11);
    await expect(featureGroup.locator('.llm-layer-tag', { hasText: '旁注' })).toHaveCount(4);
    await expect(featureGroup.locator('.llm-layer-tag', { hasText: '洞见' })).toHaveCount(6);
    await expect(featureGroup.locator('.llm-layer-tag', { hasText: '起草' })).toHaveCount(1);
    await expect(featureGroup.getByRole('switch', { name: '文档要点' })).toHaveAttribute('aria-checked', 'true');
    await expect(featureGroup.getByRole('switch', { name: '文档问答' })).toHaveAttribute('aria-checked', 'true');
    await expect(featureGroup.getByRole('switch', { name: '文档润色改写' })).toHaveAttribute('aria-checked', 'true');
    await expect(featureGroup.getByRole('switch', { name: '相关挑选' })).toHaveAttribute('aria-checked', 'true');
    await expect(featureGroup.getByRole('switch', { name: '标签建议' })).toHaveAttribute('aria-checked', 'true');
    await expect(featureGroup.getByRole('switch', { name: '本周一页' })).toHaveAttribute('aria-checked', 'true');
    await expect(featureGroup).toContainText('关掉某一项只隐藏它的入口，缓存保留。');
    const taskSwitch = featureGroup.getByRole('switch', { name: 'AI 批注' });
    await expect(taskSwitch).toHaveAttribute('aria-checked', 'true');

    // 关闭：开关落本机；缓存保留并在缓存区标「已关闭」
    await taskSwitch.click();
    await expect(taskSwitch).toHaveAttribute('aria-checked', 'false');
    expect(await page.evaluate(() => localStorage.getItem('note.llm.taskFlags'))).toContain(
      '"annotation.single":false',
    );
    const cacheGroup = pane.locator('.settings-group').filter({ hasText: 'AI 缓存与用量' });
    const chip = cacheGroup.locator('.llm-cache-chip').filter({ hasText: 'AI 批注' });
    await expect(chip).toContainText('1');
    await expect(chip).toContainText('已关闭');
    expect(await cacheCount()).toBe(1);

    // 刷新后开关仍关：时间线笔记菜单不再渲染批注入口
    await page.reload();
    await waitReady(page);
    const card2 = page.locator('.memo-item').first();
    await card2.getByRole('button', { name: COPY.cardMenu }).click();
    const menu2 = page.getByRole('menu', { name: COPY.cardMenu });
    await expect(menu2.getByRole('menuitem', { name: COPY.pin })).toBeVisible();
    await page.waitForTimeout(180);
    await expect(menu2.getByRole('menuitem', { name: COPY.annotAsk })).toHaveCount(0);
    await expect(menu2.getByRole('menuitem', { name: COPY.annotView })).toHaveCount(0);
    await page.keyboard.press('Escape');

    // 重开：入口回来，直接读已有缓存，不重新请求
    const dialog2 = await openSmartSettings(page);
    const pane2 = dialog2.locator('#settings-pane');
    const featureGroup2 = pane2.locator('.settings-group').filter({ hasText: 'AI 功能' });
    const switch2 = featureGroup2.getByRole('switch', { name: 'AI 批注' });
    await expect(switch2).toHaveAttribute('aria-checked', 'false');
    const chip2 = pane2.locator('.llm-cache-chip').filter({ hasText: 'AI 批注' });
    await expect(chip2).toContainText('已关闭');
    await switch2.click();
    await expect(switch2).toHaveAttribute('aria-checked', 'true');
    await expect(chip2).not.toContainText('已关闭');
    await page.keyboard.press('Escape');

    await card2.getByRole('button', { name: COPY.cardMenu }).click();
    const menu3 = page.getByRole('menu', { name: COPY.cardMenu });
    await menu3.getByRole('menuitem', { name: COPY.annotView }).click();
    await expect(card2.locator('.annot-text')).toHaveText('这条笔记里最想回头补上哪一步？');
    expect(bodies).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test('缓存与用量：按类型统计与清除、全部清除不碰其他键；调试运行记入用量账本，刷新仍在，重置后清空', async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await seedLlm(page);
    await mockChatEndpoint(page, '愿意回头看才算数，你最近在反复打磨哪一条？');
    await waitReady(page);
    await page.evaluate(() => {
      localStorage.setItem('note.annot.v3.n1.ask.0.aaaa', JSON.stringify({ text: '旧批注', model: 'm', at: 1 }));
      localStorage.setItem('note.annot.v3.pair.n1.n2.bbbb', JSON.stringify({ text: '旧对读', model: 'm', at: 1 }));
      localStorage.setItem('note.annot.week.v2.2026-12-21.cccc', JSON.stringify({ text: '旧周记', model: 'm', at: 1 }));
      localStorage.setItem('note.map.ai.k1', '1');
      localStorage.setItem('note.walk.guide.n1.old', '1');
      localStorage.setItem('note.other.keep', 'keep');
    });

    const dialog = await openSmartSettings(page);
    const pane = dialog.locator('#settings-pane');
    const cacheGroup = pane.locator('.settings-group').filter({ hasText: 'AI 缓存与用量' });
    await expect(cacheGroup.locator('.llm-cache-head .settings-row-desc')).toContainText('共 5 条');
    await expect(cacheGroup.locator('.llm-cache-chip')).toHaveCount(5);
    await expect(cacheGroup.locator('.llm-cache-chip').filter({ hasText: 'AI 批注' })).toContainText('1');
    await expect(cacheGroup.locator('.llm-cache-chip').filter({ hasText: '旧版漫步' })).toContainText('1');

    // 分类型清除：只清对读，其余保留
    await cacheGroup.getByRole('button', { name: '清除对读' }).click();
    await expect(cacheGroup.locator('.llm-cache-feedback')).toHaveText('已清除 1 条对读缓存。');
    await expect(cacheGroup.locator('.llm-cache-chip').filter({ hasText: '对读' })).toHaveCount(0);
    await expect(cacheGroup.locator('.llm-cache-head .settings-row-desc')).toContainText('共 4 条');
    expect(await page.evaluate(() => localStorage.getItem('note.annot.v3.n1.ask.0.aaaa'))).not.toBeNull();

    // 校样台调试运行：照常计入本机用量（调试桶）
    const play = dialog.locator('.llm-play');
    await play.getByRole('button', { name: /运行/ }).click();
    await expect(play.locator('.llm-play-annot')).toContainText('愿意回头看才算数');
    const usageBig = cacheGroup.locator('.llm-usage-big');
    await expect(usageBig).toHaveText('1 次 · 368 tokens');
    await expect(cacheGroup.locator('.llm-usage-split')).toHaveText('调试 1');
    await expect(cacheGroup.locator('.llm-usage-badge')).toHaveText('只在这台设备');

    // 刷新后用量仍在（只存本机），再重置并确认清空
    await page.reload();
    await waitReady(page);
    const dialog2 = await openSmartSettings(page);
    const pane2 = dialog2.locator('#settings-pane');
    const cacheGroup2 = pane2.locator('.settings-group').filter({ hasText: 'AI 缓存与用量' });
    await expect(cacheGroup2.locator('.llm-usage-big')).toHaveText('1 次 · 368 tokens');
    await cacheGroup2.getByRole('button', { name: '重置' }).click();
    await expect(cacheGroup2.locator('.llm-usage-big')).toHaveText('0 次 · 0 tokens');
    await expect(cacheGroup2.locator('.llm-usage-empty')).toHaveText('还没有用量记录。');
    await expect(cacheGroup2.locator('.llm-usage-feedback')).toHaveText('已重置本月用量。');
    expect(await page.evaluate(() => localStorage.getItem('note.llm.usage.v1'))).toBeNull();

    // 全部清除：只清 AI 缓存，其他键与配置保留
    await cacheGroup2.getByRole('button', { name: '全部清除' }).click();
    await expect(cacheGroup2.locator('.llm-cache-feedback')).toHaveText('已清除 4 条 AI 缓存。');
    await expect(cacheGroup2.locator('.llm-cache-empty')).toHaveText('没有可清除的 AI 缓存。');
    await expect(cacheGroup2.locator('.llm-cache-head .settings-row-desc')).toContainText('共 0 条');
    expect(await page.evaluate(() => localStorage.getItem('note.other.keep'))).toBe('keep');
    expect(await page.evaluate(() => localStorage.getItem('note.llm.apiKey'))).toBe('sk-test-key7c1d');

    const axe = await new AxeBuilder({ page })
      .include('.llm-cache-body')
      .include('.llm-usage-row')
      .include('.llm-feature-row')
      .analyze();
    const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious, JSON.stringify(serious.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })))).toEqual(
      [],
    );
    expect(errors).toEqual([]);
  });
});
