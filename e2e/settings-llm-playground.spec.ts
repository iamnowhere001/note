import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { sendNote, trackErrors, waitReady } from './helpers.ts';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
};

/** 写死本机大模型配置（指向任意兼容端点，由 page.route 拦截） */
async function seedLlm(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('note.llm.provider', 'deepseek');
    localStorage.setItem('note.llm.baseUrl', 'https://api.deepseek.com');
    localStorage.setItem('note.llm.model', 'deepseek-flash');
    localStorage.setItem('note.llm.apiKey', 'test-key');
    localStorage.setItem('note.llm.enabled', 'on');
  });
}

function defaultReply(body: string): string {
  let user = body;
  try {
    const payload = JSON.parse(body) as { messages?: Array<{ role: string; content: string }> };
    user = payload.messages?.find((message) => message.role === 'user')?.content ?? body;
  } catch {
    // 保持原始请求体
  }
  if (body.includes('只输出 JSON') || user.includes('只输出 JSON')) {
    const matches = [...user.matchAll(/^- \[([^\]]+)\] (.+?)（/gm)];
    const names: Record<string, string> = {};
    if (matches[0]?.[1]) names[matches[0][1]] = '重读与留白';
    return JSON.stringify({ reading: '这周你在本地优先和卡片方法之间来回。', names, next: ['把卡片方法写进这周回顾。', '给本地优先标出边界。'] });
  }
  if (body.includes('提炼成 3–5 条要点')) {
    return JSON.stringify({ points: ['先写下来', '定期回看', '回看时补一句'] });
  }
  if (body.includes('只输出改写后的正文本身')) {
    return '回头看，才算真的读懂。';
  }
  if (body.includes('候选笔记（id 只能从这里选）')) {
    const id = /id=([^：\s\\"]+)/.exec(body)?.[1] ?? 'playground';
    return JSON.stringify({ picks: [{ id, reason: '都写到回头看' }] });
  }
  if (body.includes('已有标签：')) {
    const tag = /已有标签：([^、\s\\"]+)/.exec(body)?.[1] ?? '产品';
    return JSON.stringify({ tags: [tag] });
  }
  if (body.includes('分块标题')) {
    const heading = /\[分块 1\] 标题：([^\n]+)/.exec(user)?.[1]?.trim() ?? '开头';
    return `这篇文档主要在说：把想法记下来 [§ ${heading}]。`;
  }
  if (body.includes('周记整理者')) {
    return JSON.stringify({
      keywords: ['慢', '先跑'],
      points: ['先把一页读完，再谈速度。', '先跑起来比完美计划要紧。', '回头重读才算真的读懂。'],
      question: '这周的节奏你想怎么排？',
    });
  }
  if (body.includes('条笔记，写了')) {
    return JSON.stringify({
      keywords: ['放下', '三件', '来回'],
      tension: '这一周你在三件事之间来回。',
      question: '最想先放下的是哪一件？',
    });
  }
  return '愿意回头看才算数，你最近在反复打磨哪一条？';
}

async function mockChatEndpoint(page: Page, reply: (body: string) => string = defaultReply): Promise<string[]> {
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
      body: JSON.stringify({
        model: 'mock-model',
        choices: [{ message: { content: reply(body) } }],
        usage: { prompt_tokens: 320, completion_tokens: 48, total_tokens: 368 },
      }),
    });
  });
  return bodies;
}

async function openSmartTab(page: Page) {
  await page.evaluate(() => {
    location.hash = '#/settings';
  });
  const dialog = page.getByRole('dialog', { name: '设置' });
  await dialog.locator('.settings-rail').getByRole('button', { name: '智能', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: '智能', level: 1 })).toBeVisible();
  return dialog;
}

function playGroup(dialog: ReturnType<Page['getByRole']>, page: Page) {
  return dialog.locator('.settings-group').filter({
    has: page.getByRole('heading', { name: '大模型试一试', exact: true }),
  });
}

test.describe('设置：大模型试一试校样台（M104-03）', () => {
  test('空态可跳到缺项字段；总开关关着可调试；对开校样给提示词、结果、tokens 与内存调试记录；不写正式缓存；axe 无 serious', async ({
    page,
  }) => {
    const errors = trackErrors(page);
    const bodies = await mockChatEndpoint(page);
    await waitReady(page);
    const dialog = await openSmartTab(page);
    const group = playGroup(dialog, page);
    await expect(group.locator('.settings-group-hint')).toHaveText('校样台 · 不写缓存、不动笔记');

    // 配置不完整：不给运行按钮，只给说明与「去填写」，点了定位到 API Key
    await expect(group.locator('.llm-play-empty-text')).toHaveText('先在上面填好地址、模型与 Key，就能在这里试');
    await group.getByRole('button', { name: '去填写' }).click();
    await expect(dialog.locator('#llm-api-key')).toBeFocused();
    expect(bodies).toEqual([]);

    // 填好 Key 但总开关关着：调试可用，顶部有提示条，可就地「立即启用」
    await dialog.locator('#llm-api-key').fill('test-key');
    await expect(group.locator('.llm-play-offbar-text')).toHaveText('总开关关着：调试可用，正式入口不会出现');
    await group.getByRole('button', { name: '打开总开关' }).click();
    await expect(group.locator('.llm-play-offbar')).toHaveCount(0);
    await expect(dialog.getByRole('switch', { name: '启用大模型 API' })).toHaveAttribute('aria-checked', 'true');

    // 任务 chips 来自注册表（当前 11 个：M104-06–08 文档四项、M104-09 相关挑选 / 标签建议、M104-10 本周一页），默认单卡批注；左页提示词含当前示例
    const chips = group.locator('.llm-play-chip');
    await expect(chips).toHaveCount(11);
    await expect(chips.nth(4)).toContainText('文档选区');
    await expect(chips.nth(5)).toContainText('文档要点');
    await expect(chips.nth(6)).toContainText('文档问答');
    await expect(chips.nth(7)).toContainText('选区润色');
    await expect(chips.nth(8)).toContainText('相关挑选');
    await expect(chips.nth(9)).toContainText('标签建议');
    await expect(chips.nth(10)).toContainText('本周一页');
    await expect(chips.nth(0)).toContainText('单卡批注');
    await expect(chips.nth(0)).toHaveAttribute('aria-pressed', 'true');
    await expect(group.locator('.llm-play-prompt')).toContainText('读《卡片笔记写作法》');
    await expect(group.locator('.llm-play-sheet-meta').first()).toHaveText(/^约 \d+ 字$/);
    await expect(group.locator('.llm-play-idle')).toHaveText('点「运行」，看看模型怎么回。');

    // 运行：右页出批注徽标与正文、耗时、tokens；左页「会发出去」与右页结果同屏
    await group.getByRole('button', { name: /运行/ }).click();
    await expect(group.locator('.llm-play-badge')).toHaveText('大模型批注');
    await expect(group.locator('.llm-play-annot')).toContainText('愿意回头看才算数');
    await expect(group.locator('.llm-play-sheet-meta').nth(1)).toContainText('完成 · ');
    await expect(group.locator('.llm-play-meta-strip')).toHaveText('输入 320 · 输出 48 tokens');
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain('读《卡片笔记写作法》');
    // 调试运行不读写正式缓存
    expect(
      await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('note.annot.v3.')).length),
    ).toBe(0);

    // 调试记录：1 条，含任务名、模型名、耗时与总 tokens；再跑一次变 2 条且最新在前
    const items = group.locator('.llm-play-history-item');
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText('单卡批注');
    await expect(items.first()).toContainText('mock-model');
    await expect(items.first()).toContainText('368 tokens');
    await group.getByRole('button', { name: '再跑一次' }).click();
    await expect(items).toHaveCount(2);
    expect(bodies).toHaveLength(2);

    // 复制：按钮短暂切到「已复制」
    await group.getByRole('button', { name: '复制' }).click();
    await expect(group.getByRole('button', { name: '已复制' })).toBeVisible();

    // Esc 只收临时状态不关设置；⌘↵ 再跑一次
    await group.getByRole('button', { name: '展开全文' }).click();
    await expect(group.locator('.llm-play-prompt')).toHaveClass(/is-open/);
    await group.getByRole('button', { name: '本次参数（不改正式配置）' }).click();
    await expect(group.locator('.llm-play-params')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(group.locator('.llm-play-params')).toHaveCount(0);
    await expect(group.locator('.llm-play-prompt')).not.toHaveClass(/is-open/);
    await expect(dialog).toBeVisible();
    await chips.nth(0).focus();
    await page.keyboard.press('Control+Enter');
    await expect(items).toHaveCount(3);
    expect(bodies).toHaveLength(3);

    // axe：展开结果与调试记录后检查 serious / critical 为 0
    const axe = await new AxeBuilder({ page }).include('.llm-play').analyze();
    const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious, JSON.stringify(serious.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })))).toEqual([]);

    // 清空调试记录
    await group.getByRole('button', { name: '清空' }).click();
    await expect(group.locator('.llm-play-history')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('切任务与三来源素材：周记、地图解读改名、我的笔记、自己写；本次参数只随这次请求发出', async ({ page }) => {
    const errors = trackErrors(page);
    await seedLlm(page);
    const bodies = await mockChatEndpoint(page);
    await waitReady(page);
    await sendNote(page, '读《卡片笔记写作法》：记下来只是开始，愿意回头看才算数。 #读书');
    await sendNote(page, '本地优先意味着点发送就先落库，不等网络。 #产品');

    const dialog = await openSmartTab(page);
    const group = playGroup(dialog, page);
    const chips = group.locator('.llm-play-chip');

    // 周记批注：示例三条，素材卡下有本周摘要
    await chips.nth(2).click();
    await expect(group.locator('.llm-play-context')).toHaveText('本周 3 条笔记，会取 3 条片段');
    await group.getByRole('button', { name: /运行/ }).click();
    await expect(group.locator('.llm-play-annot')).toContainText('最想先放下的是哪一件');

    // 地图解读：上下文给笔记数与高地块数；结果给解读与高地改名
    await chips.nth(3).click();
    await expect(group.locator('.llm-play-context')).toHaveText(/\d+ 条笔记汇成 \d+ 片高地/);
    await group.getByRole('button', { name: /运行/ }).click();
    await expect(group.locator('.llm-play-badge')).toHaveText('地图解读');
    await expect(group.locator('.llm-play-annot')).toContainText('本地优先和卡片方法之间来回');
    await expect(group.locator('.llm-play-mapname-to')).toHaveText('重读与留白');
    await expect(group.locator('.llm-play-mapnext-item')).toHaveCount(2);
    await expect(group.locator('.llm-play-mapnext')).toContainText('把卡片方法写进这周回顾');

    // 文档要点：结构化要点按列表渲染（非 JSON）
    await chips.nth(5).click();
    await group.getByRole('button', { name: /运行/ }).click();
    await expect(group.locator('.llm-play-badge')).toHaveText('文档要点');
    await expect(group.locator('.llm-play-points li')).toHaveCount(3);
    await expect(group.locator('.llm-play-points')).toContainText('定期回看');
    await expect(group.locator('.llm-play-points')).not.toContainText('"points"');

    // 文档问答：答案为正文（含引用），徽标标任务名
    await chips.nth(6).click();
    await group.getByRole('button', { name: /运行/ }).click();
    await expect(group.locator('.llm-play-badge')).toHaveText('文档问答');
    await expect(group.locator('.llm-play-annot')).toContainText('这篇文档主要在说');

    // 选区润色（起草层）：改写结果按正文渲染，徽标标任务名与起草层
    await chips.nth(7).click();
    await group.getByRole('button', { name: /运行/ }).click();
    await expect(group.locator('.llm-play-badge')).toHaveText('选区润色');
    await expect(group.locator('.llm-play-annot')).toContainText('回头看，才算真的读懂');

    // 相关挑选（洞见层）：结果给出候选摘要 + 理由，徽标标任务名
    await chips.nth(8).click();
    await group.getByRole('button', { name: /运行/ }).click();
    await expect(group.locator('.llm-play-badge')).toHaveText('相关挑选');
    await expect(group.locator('.llm-play-annot')).toContainText('都写到回头看');

    // 标签建议（洞见层）：结果只列已有标签 chip，徽标标任务名
    await chips.nth(9).click();
    await group.getByRole('button', { name: /运行/ }).click();
    await expect(group.locator('.llm-play-badge')).toHaveText('标签建议');
    await expect(group.locator('.llm-play-annot')).toContainText('#产品');

    // 本周一页（洞见层）：关键词 chip + 三条要点 + 一个问题，素材卡下复用本周摘要
    await chips.nth(10).click();
    await expect(group.locator('.llm-play-context')).toHaveText('本周 3 条笔记，会取 3 条片段');
    await group.getByRole('button', { name: /运行/ }).click();
    await expect(group.locator('.llm-play-badge')).toHaveText('本周一页');
    await expect(group.locator('.llm-play-weekkey')).toHaveText(['慢', '先跑']);
    await expect(group.locator('.llm-play-points li')).toHaveCount(3);
    await expect(group.locator('.llm-play-points')).toContainText('回头重读才算真的读懂');
    await expect(group.locator('.llm-play-annot')).toContainText('这周的节奏你想怎么排');

    // 我的笔记：下拉只列真实笔记（2 条），只读展示选中正文
    await group.locator('.llm-play .seg').getByRole('button', { name: '我的笔记', exact: true }).click();
    await expect(group.locator('.llm-play-sample select option')).toHaveCount(2);
    await expect(group.locator('.llm-play-sample-text')).toContainText('本地优先');

    // 自己写：输入框限 500 字并计数
    await group.locator('.llm-play .seg').getByRole('button', { name: '自己写', exact: true }).click();
    const textarea = group.locator('#llm-play-custom');
    await textarea.fill('自己写一条关于睡眠的观察');
    await expect(group.locator('.llm-play-count')).toHaveText('12 / 500');

    // 对读批注 + 自己写：没有伙伴时用固定样片补位，左页与素材卡如实展示
    await chips.nth(1).click();
    await expect(group.locator('.llm-play-context')).toContainText('对读：重读旧笔记时');
    await expect(group.locator('.llm-play-prompt')).toContainText('自己写一条关于睡眠的观察');

    // 本次参数：只改这次运行，不改写大模型配置；Esc 收起不关设置
    await group.getByRole('button', { name: '本次参数（不改正式配置）' }).click();
    await group.locator('#llm-play-temp').fill('0.3');
    await group.locator('#llm-play-max').fill('256');
    await group.locator('.llm-play-param .seg').getByRole('button', { name: '关', exact: true }).click();
    const before = bodies.length;
    await group.getByRole('button', { name: /运行/ }).click();
    await expect(group.locator('.llm-play-annot')).toContainText('愿意回头看才算数');
    const sent = JSON.parse(bodies[bodies.length - 1] ?? '{}') as {
      temperature?: number;
      max_tokens?: number;
      thinking?: { type?: string };
    };
    expect(sent.temperature).toBe(0.3);
    expect(sent.max_tokens).toBe(256);
    expect(sent.thinking?.type).toBe('disabled');
    expect(bodies.length).toBe(before + 1);
    expect(await page.evaluate(() => localStorage.getItem('note.llm.enabled'))).toBe('on');
    await page.keyboard.press('Escape');
    await expect(group.locator('.llm-play-params')).toHaveCount(0);
    await expect(dialog).toBeVisible();
    // 配置里的模型值未被本次参数改写；摘要收起态仍显示原模型，点「修改配置」回到表单
    await expect(dialog.locator('.llm-summary')).toContainText('deepseek-flash');
    await dialog.getByRole('button', { name: '修改配置' }).click();
    await expect(dialog.locator('#llm-model')).toHaveValue('deepseek-flash');
    expect(errors).toEqual([]);
  });

  test('390px 移动端：对开校样改为上下双页、无横向溢出、可运行并看到结果', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedLlm(page);
    const errors = trackErrors(page);
    await mockChatEndpoint(page);
    await waitReady(page);
    const dialog = await openSmartTab(page);
    const group = playGroup(dialog, page);

    const sheets = group.locator('.llm-play-sheet');
    await expect(sheets).toHaveCount(2);
    const top = await sheets.nth(0).boundingBox();
    const bottom = await sheets.nth(1).boundingBox();
    expect(top).not.toBeNull();
    expect(bottom).not.toBeNull();
    if (top && bottom) {
      expect(bottom.y).toBeGreaterThan(top.y + top.height - 2);
      expect(Math.abs(bottom.x - top.x)).toBeLessThanOrEqual(2);
    }
    await group.getByRole('button', { name: /运行/ }).click();
    await expect(group.locator('.llm-play-annot')).toContainText('愿意回头看才算数');

    const pane = dialog.locator('#settings-pane');
    const overflow = await pane.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.client + 1);
    expect(errors).toEqual([]);
  });
});