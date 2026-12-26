import { expect, test, type Browser, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { SEND_KEY, sendNote, waitReady } from './helpers.ts';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
};

const WEEK_REPLY = JSON.stringify({
  keywords: ['慢', '先跑', '节奏'],
  tension: '你一边写「慢就是快」，一边又想「先跑起来」。',
  question: '这两种节奏里，哪一种更像你真正想要的？',
});
const WEEK_TEXT = '你一边写「慢就是快」，一边又想「先跑起来」。这两种节奏里，哪一种更像你真正想要的？';
const WEEK_REPLY_2 = JSON.stringify({
  keywords: ['读完', '十分钟', '坐下'],
  tension: '你一边写「先把一页读完」，一边写「今天先做十分钟」。',
  question: '哪一件更让你愿意坐下来？',
});
const WEEK_TEXT_2 = '你一边写「先把一页读完」，一边写「今天先做十分钟」。哪一件更让你愿意坐下来？';

const weeklyLines = (scope: ReturnType<Page['locator']>) => scope.locator('.annot-weekly-lines');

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

async function seedWeek(page: Page): Promise<void> {
  await waitReady(page);
  await sendNote(page, '#读书 复习第一条：慢就是快，先把一页读完，再谈速度。');
  await sendNote(page, '#读书 复习第二条：先跑起来，比完美计划更要紧，今天先做十分钟。');
  await page.evaluate(() => {
    location.hash = '#/weekly';
  });
  await expect(page.locator('.weekly-folio')).toBeVisible();
  await expect(page.locator('.weekly-reads .memo-item')).toHaveCount(2);
}

const weeklyKeys = (page: Page) =>
  page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('note.annot.week.v2.')));

const weeklyRow = (page: Page) => page.locator('.weekly-folio .weekly-annot-row');

test.describe('周记批注 v2（ADR-0034 · M104-05）', () => {
  test('关闭 AI 增强：每周回顾不出现「周记批注」入口', async ({ page }) => {
    await seedWeek(page);
    await expect(weeklyRow(page).getByRole('button', { name: COPY.annotWeekly })).toHaveCount(0);
    await expect(weeklyRow(page).locator('.annot')).toHaveCount(0);
  });

  test('每周回顾「周记批注」：首次预览 → 发送 → 收起再看命中缓存 → 换一条替换 → 清除单条', async ({ page }) => {
    const bodies = await setupLlm(page, [WEEK_REPLY, WEEK_REPLY_2]);
    await seedWeek(page);
    const row = weeklyRow(page);
    const entry = row.getByRole('button', { name: COPY.annotWeekly });
    await expect(entry).toBeVisible();
    await page.waitForTimeout(150);
    expect(bodies).toHaveLength(0);

    await entry.click();
    const annot = row.locator('.annot');
    await expect(annot.locator('.annot-preview-title')).toContainText('会发送给 DeepSeek（deepseek-flash）：');
    await expect(annot.locator('.annot-preview-body')).toContainText('这一周的 2 条笔记片段（每条不超过 160 字）');
    await expect(annot.locator('.weekly-annot-note')).toHaveText(COPY.annotWeeklyNote);
    expect(bodies).toHaveLength(0);

    await annot.getByRole('button', { name: COPY.annotPreviewSend }).click();
    await expect(weeklyLines(annot)).toHaveText(WEEK_TEXT);
    await expect(annot.locator('.annot-weekly-keyword')).toHaveText(['慢', '先跑', '节奏']);
    await expect(annot.locator('.annot-sign')).toContainText(COPY.annotBadge);
    await expect(annot.locator('.annot-model')).toHaveText('mock-model');
    await expect(annot.locator('.weekly-annot-note')).toHaveText(COPY.annotWeeklyNote);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain('3 个关键词');
    expect(bodies[0]).toContain('只输出一个 JSON 对象');
    expect(bodies[0]).toContain('这一周（');
    expect(bodies[0]).toContain('慢就是快');
    expect(bodies[0]).toContain('先跑起来');
    expect(bodies[0]).toContain('常写标签：#读书');
    expect(bodies[0]).not.toContain('note.annot');
    expect(await page.evaluate(() => localStorage.getItem('note.llm.notice.week.v1'))).toBe('1');
    const keys = await weeklyKeys(page);
    expect(keys).toHaveLength(1);
    expect(keys[0]).toContain('note.annot.week.v2.');
    expect(await page.evaluate(() => Object.keys(localStorage).some((key) => key.startsWith('note.annot.v3.')))).toBe(false);

    // 收起后再点「周记批注」：只展示缓存，不重复请求
    await annot.getByRole('button', { name: COPY.collapse }).click();
    await expect(row.locator('.annot')).toHaveCount(0);
    await row.getByRole('button', { name: COPY.annotWeekly }).click();
    await expect(weeklyLines(row.locator('.annot'))).toHaveText(WEEK_TEXT);
    await expect(row.locator('.annot-weekly-keyword')).toHaveText(['慢', '先跑', '节奏']);
    expect(bodies).toHaveLength(1);

    // 换一条：附上一条批注，要求换角度；同一周快照仍只有一条缓存
    await row.locator('.annot').getByRole('button', { name: COPY.annotWeeklyAgain }).click();
    await expect(weeklyLines(row.locator('.annot'))).toHaveText(WEEK_TEXT_2);
    await expect(row.locator('.annot-weekly-keyword')).toHaveText(['读完', '十分钟', '坐下']);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toContain('上一条周记批注');
    expect(bodies[1]).toContain('关键词：慢 / 先跑 / 节奏');
    expect(await weeklyKeys(page)).toHaveLength(1);

    // 清除这条：只清当前周快照，不弹成功 Toast
    await row.locator('.annot').getByRole('button', { name: COPY.annotClearOne }).click();
    await expect(row.locator('.annot .annot-weekly-lines')).toHaveCount(0);
    await expect(row.locator('.annot').getByRole('button', { name: COPY.annotAsk })).toBeVisible();
    expect(await weeklyKeys(page)).toHaveLength(0);
  });

  test('编辑本周笔记后周记批注自动收起且不自动重发；再次点开才按新快照请求', async ({ page }) => {
    const bodies = await setupLlm(page, [WEEK_REPLY]);
    await seedWeek(page);
    const row = weeklyRow(page);
    await row.getByRole('button', { name: COPY.annotWeekly }).click();
    await row.locator('.annot').getByRole('button', { name: COPY.annotPreviewSend }).click();
    await expect(weeklyLines(row.locator('.annot'))).toHaveText(WEEK_TEXT);
    expect(bodies).toHaveLength(1);

    const card = page.locator('.weekly-reads .memo-item').filter({ hasText: '慢就是快' }).first();
    await card.locator('.memo-body').dblclick();
    const editor = page.locator('[aria-label="编辑笔记"][contenteditable]');
    await editor.fill('#读书 复习第一条：慢就是快，先把一页读完，再谈速度。今天补一句。');
    await editor.press(SEND_KEY);

    await expect(row.locator('.annot')).toHaveCount(0);
    await expect(row.getByRole('button', { name: COPY.annotWeekly })).toBeVisible();
    await page.waitForTimeout(200);
    expect(bodies).toHaveLength(1);

    await row.getByRole('button', { name: COPY.annotWeekly }).click();
    await expect(weeklyLines(row.locator('.annot'))).toHaveText(WEEK_TEXT);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toContain('今天补一句');
    expect(await weeklyKeys(page)).toHaveLength(1);
  });

  test('沉默合法：模型回「无」时显示中性「这一周没有批注。」且不写缓存、不报错', async ({ page }) => {
    const bodies = await setupLlm(page, ['无']);
    await seedWeek(page);
    const row = weeklyRow(page);
    await row.getByRole('button', { name: COPY.annotWeekly }).click();
    await row.locator('.annot').getByRole('button', { name: COPY.annotPreviewSend }).click();
    await expect(row.locator('.annot')).toHaveClass(/is-silence/);
    await expect(row.locator('.annot-text')).toHaveText(COPY.annotWeeklySilence);
    await expect(row.locator('.annot-error')).toHaveCount(0);
    expect(bodies).toHaveLength(1);
    expect(await weeklyKeys(page)).toHaveLength(0);
    await expect(row.locator('.annot').getByRole('button', { name: COPY.annotAsk })).toBeVisible();
  });

  test('390px 窄屏：一页周记内入口与预览可见，不横向溢出', async ({ browser }: { browser: Browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await setupLlm(page, ['无']);
    await seedWeek(page);
    const row = weeklyRow(page);
    await row.getByRole('button', { name: COPY.annotWeekly }).click();
    const annot = row.locator('.annot');
    await expect(annot.locator('.annot-preview-title')).toContainText('会发送给 DeepSeek');
    await expect(annot.locator('.weekly-annot-note')).toHaveText(COPY.annotWeeklyNote);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await ctx.close();
  });
});