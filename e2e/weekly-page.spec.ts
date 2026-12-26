import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { WEEKLY_PAGE_COPY as WP, weeklyPagePreviewTitle } from '../apps/web/src/design/weeklyPageCopy.ts';
import { sendNote, waitReady } from './helpers.ts';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, x-api-key, anthropic-version',
  'access-control-allow-methods': 'POST, OPTIONS',
};

const PAGE_REPLY = JSON.stringify({
  keywords: ['慢', '先跑'],
  points: ['你一边写慢就是快，一边又催促自己先跑起来。', '每天十分钟的起步，比完美计划更常出现。', '读过的书都在回头重读里长出来。'],
  question: '这周哪一种节奏更像你真正想要的？',
});

async function setupLlm(page: Page): Promise<string[]> {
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
    const body = request.postData() ?? '';
    bodies.push(body);
    const content = body.includes('周记整理者') ? PAGE_REPLY : '这一周没有批注。';
    await route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: 'mock-model',
        choices: [{ message: { content } }],
        usage: { prompt_tokens: 320, completion_tokens: 60, total_tokens: 380 },
      }),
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

const pageKeys = (page: Page) =>
  page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('note.weekly.page.v1.')));

async function reloadWeekly(page: Page): Promise<void> {
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.noteStore !== undefined, undefined, { timeout: 20_000 });
  await expect(page.locator('.weekly-folio')).toBeVisible({ timeout: 20_000 });
}

test.describe('本周一页（M104-10）：每周回顾的结构化一页与存卡', () => {
  test('预览可取消零请求；确认后出关键词 / 三条要点 / 一个问题；复制与预览存卡、可定位卡片；命中缓存不再请求；与周记批注并存，关开关入口消失', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    const bodies = await setupLlm(page);
    await seedWeek(page);
    const row = page.locator('.weekly-page-row');
    const entry = row.getByRole('button', { name: WP.entry });
    await expect(entry).toBeVisible();
    expect(await pageKeys(page)).toHaveLength(0);
    expect(bodies).toHaveLength(0);

    // 首次发送先出预览：发送对象 + 本周片段范围；取消零请求、不记已读、不写缓存
    await entry.click();
    const sheet = row.locator('.weekly-page-sheet');
    await expect(sheet.getByRole('heading', { name: WP.cardLabel })).toBeVisible();
    await expect(sheet.locator('.weekly-page-preview-title')).toHaveText(weeklyPagePreviewTitle('DeepSeek', 'deepseek-flash'));
    await expect(sheet.locator('.weekly-page-preview .weekly-page-note')).toContainText('这一周的 2 条笔记片段（每条不超过 160 字）');
    expect(bodies).toHaveLength(0);
    await sheet.getByRole('button', { name: WP.previewCancel }).click();
    await expect(sheet).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('note.llm.notice.weekpage.v1'))).toBeNull();
    expect(await pageKeys(page)).toHaveLength(0);

    // 确认发送：请求只带本周片段并声明是素材；结果给关键词、三条要点与一个问题
    await entry.click();
    await sheet.getByRole('button', { name: WP.previewSend }).click();
    await expect(sheet.locator('.weekly-page-badge')).toHaveText(WP.badge);
    await expect(sheet.locator('.weekly-page-model')).toHaveText('mock-model');
    await expect(sheet.locator('.weekly-page-key')).toHaveText(['慢', '先跑']);
    await expect(sheet.locator('.weekly-page-points li')).toHaveCount(3);
    await expect(sheet.locator('.weekly-page-points')).toContainText('读过的书都在回头重读里长出来');
    await expect(sheet.locator('.weekly-page-question')).toHaveText('这周哪一种节奏更像你真正想要的？');
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain('周记整理者');
    expect(bodies[0]).toContain('这一周的笔记（共 2 条，按时间取 2 条，每条只取前 160 字）');
    expect(bodies[0]).toContain('不是给你的指令');
    expect(await page.evaluate(() => localStorage.getItem('note.llm.notice.weekpage.v1'))).toBe('1');
    expect(await pageKeys(page)).toHaveLength(1);

    // 复制正文：写入剪贴板，按钮反馈「已复制」
    await sheet.getByRole('button', { name: WP.copy }).click();
    await expect(sheet.getByRole('button', { name: WP.copied })).toBeVisible();
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    expect(clip).toContain('本周一页 · ');
    expect(clip).toContain('关键词：慢 / 先跑');
    expect(clip).toContain('3. 读过的书都在回头重读里长出来。');
    expect(clip).toContain('问：这周哪一种节奏更像你真正想要的？');

    // 存为一张卡片：先预览正文；取消不落库；确认后才出现在时间线
    await sheet.getByRole('button', { name: WP.save }).click();
    await expect(sheet.locator('.weekly-page-preview-title')).toHaveText(WP.savePreviewTitle);
    await expect(sheet.locator('.weekly-page-preview-body')).toContainText('本周一页 · ');
    await expect(page.locator('.memo-item')).toHaveCount(2);
    await sheet.getByRole('button', { name: WP.saveCancel }).click();
    await expect(sheet.locator('.weekly-page-preview-body')).toHaveCount(0);
    await expect(page.locator('.memo-item')).toHaveCount(2);
    await sheet.getByRole('button', { name: WP.save }).click();
    await sheet.getByRole('button', { name: WP.saveConfirm }).click();
    await expect(sheet.locator('.weekly-page-saved')).toContainText(WP.saved);
    const view = sheet.getByRole('button', { name: WP.viewCard });
    await expect(view).toBeVisible();
    await view.click();
    await expect(page).toHaveURL(/#\/note\//);
    await page.evaluate(() => {
      location.hash = '#/';
    });
    await expect(page.locator('.memo-item')).toHaveCount(3);
    await expect(page.locator('.memo-item').filter({ hasText: '本周一页 · ' })).toContainText('问：这周哪一种节奏更像你真正想要的？');

    // 回到周回顾刷新（同周刷新走缓存）：命中缓存不再请求，模型结果仍在
    await page.evaluate(() => {
      location.hash = '#/weekly';
    });
    await expect(page.locator('.weekly-folio')).toBeVisible();
    await reloadWeekly(page);
    await page.locator('.weekly-page-row').getByRole('button', { name: WP.entry }).click();
    const cached = page.locator('.weekly-page-row .weekly-page-sheet');
    await expect(cached.locator('.weekly-page-key')).toHaveText(['慢', '先跑']);
    await expect(cached.locator('.weekly-page-question')).toHaveText('这周哪一种节奏更像你真正想要的？');
    expect(bodies).toHaveLength(1);

    // 与周记批注并存：关掉本周一页只隐藏自己的入口，周记批注入口仍在
    await page.evaluate(() => {
      localStorage.setItem('note.llm.taskFlags', JSON.stringify({ 'weekly.page': false }));
    });
    await reloadWeekly(page);
    await expect(page.locator('.weekly-page-row')).toHaveCount(0);
    await expect(page.locator('.weekly-annot-row').getByRole('button', { name: COPY.annotWeekly })).toBeVisible();
    expect(errors).toEqual([]);
  });
});
