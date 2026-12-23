import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { makeNote, sendNote, waitReady } from './helpers.ts';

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

const annotCount = (page: Page) =>
  page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('note.annot.v2.')).length);

test.describe('大模型批注入口（ADR-0033 · M55-01 / M55-02）', () => {
  test('关闭大模型增强：时间线卡片菜单与回顾页都不出现批注入口', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '#读书 关闭大模型时，卡片菜单和周回顾都不该出现批注入口。');
    const card = page.locator('.memo-item').first();
    await card.getByRole('button', { name: COPY.cardMenu }).click();
    const menu = page.getByRole('menu', { name: COPY.cardMenu });
    await expect(menu.getByRole('menuitem', { name: COPY.pin })).toBeVisible();
    await page.waitForTimeout(200);
    await expect(menu.getByRole('menuitem', { name: COPY.annotAsk })).toHaveCount(0);
    await expect(menu.getByRole('menuitem', { name: COPY.annotView })).toHaveCount(0);
    await page.keyboard.press('Escape');

    await page.evaluate(() => {
      location.hash = '#/weekly';
    });
    await expect(page.locator('.weekly-reads .memo-item').first()).toContainText('关闭大模型时');
    await page.waitForTimeout(200);
    await expect(page.locator('.weekly-reads').getByRole('button', { name: COPY.annotAsk })).toHaveCount(0);
  });

  test('时间线卡片「…」菜单：预览后展开、收起再开命中缓存、删卡尽力清掉批注', async ({ page }) => {
    const bodies = await setupLlm(page, ['「这张卡片里最想回头补上哪一步？」']);
    await waitReady(page);
    const content = '#读书 时间线卡片批注：今天整理旧笔记，发现自己总是先收藏再读，很少回头整理。';
    await sendNote(page, content);
    const card = page.locator('.memo-item').first();
    await card.getByRole('button', { name: COPY.cardMenu }).click();
    const menu = page.getByRole('menu', { name: COPY.cardMenu });
    await menu.getByRole('menuitem', { name: COPY.annotAsk }).click();

    const annot = card.locator('.annot');
    await expect(annot).toContainText('会发送给 DeepSeek（deepseek-flash）：');
    expect(bodies).toHaveLength(0);
    await annot.getByRole('button', { name: COPY.annotPreviewSend }).click();
    await expect(annot.locator('.annot-text')).toHaveText('这张卡片里最想回头补上哪一步？');
    await expect(annot.locator('.annot-model')).toHaveText('mock-model');
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain('时间线卡片批注：今天整理旧笔记');
    expect(bodies[0]).toContain('今天写下');
    expect(await annotCount(page)).toBe(1);

    // 收起后菜单文案变为「查看批注」；再点只读缓存，不重复请求
    await annot.getByRole('button', { name: COPY.collapse }).click();
    await expect(card.locator('.annot')).toHaveCount(0);
    await card.getByRole('button', { name: COPY.cardMenu }).click();
    await menu.getByRole('menuitem', { name: COPY.annotView }).click();
    await expect(card.locator('.annot-text')).toHaveText('这张卡片里最想回头补上哪一步？');
    expect(bodies).toHaveLength(1);

    // 删除卡片：尽力清掉这张卡的全部批注缓存
    await card.locator('.annot').getByRole('button', { name: COPY.collapse }).click();
    await card.getByRole('button', { name: COPY.cardMenu }).click();
    await menu.getByRole('menuitem', { name: COPY.deleteNote }).click();
    await expect(page.locator('.memo-item').filter({ hasText: '时间线卡片批注' })).toHaveCount(0);
    await expect.poll(() => annotCount(page)).toBe(0);
  });

  test('每周回顾「重读三张」下方入口：不自动请求，批注与时间线卡片菜单共享缓存', async ({ page }) => {
    const bodies = await setupLlm(page, ['「把这件事放进这一周，哪一天最想再改一次？」']);
    await waitReady(page);
    await sendNote(page, '#工作 周回顾批注入口：这周把同步重试的边界条件梳理清楚了，还差回滚验证。');
    await page.evaluate(() => {
      location.hash = '#/weekly';
    });
    const card = page.locator('.weekly-reads .memo-item').first();
    await expect(card).toContainText('周回顾批注入口');
    await expect(card.getByRole('button', { name: COPY.annotAsk })).toBeVisible();
    await page.waitForTimeout(150);
    expect(bodies).toHaveLength(0);

    await card.getByRole('button', { name: COPY.annotAsk }).click();
    await expect(card.locator('.annot')).toContainText('会发送给 DeepSeek（deepseek-flash）：');
    await card.getByRole('button', { name: COPY.annotPreviewSend }).click();
    await expect(card.locator('.annot-text')).toHaveText('把这件事放进这一周，哪一天最想再改一次？');
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain('今天写下');

    await card.locator('.annot').getByRole('button', { name: COPY.collapse }).click();
    await expect(card.getByRole('button', { name: COPY.annotView })).toBeVisible();

    // 回到时间线：同一张卡的「…」菜单直接显示「查看批注」，展开命中同一缓存
    await page.evaluate(() => {
      location.hash = '#/';
    });
    const memo = page.locator('.memo-item').filter({ hasText: '周回顾批注入口' });
    await memo.getByRole('button', { name: COPY.cardMenu }).click();
    const menu = page.getByRole('menu', { name: COPY.cardMenu });
    await menu.getByRole('menuitem', { name: COPY.annotView }).click();
    await expect(memo.locator('.annot-text')).toHaveText('把这件事放进这一周，哪一天最想再改一次？');
    expect(bodies).toHaveLength(1);
  });

  test('每日回顾入口：卡片下方小字按钮，展开后批次注、收起显示查看批注', async ({ page }) => {
    const bodies = await setupLlm(page, ['「过了这些天再看，你更在意哪一句？」']);
    await waitReady(page);
    const old = Date.now() - 10 * 86_400_000;
    await page.evaluate((note) => {
      const store = (window as unknown as { __noteTest?: { store: { putNote: (n: unknown) => void } } }).__noteTest?.store;
      store?.putNote(note);
    }, makeNote('22222222-2222-4222-8222-000000000001', '#复盘 十天前写下的回顾卡片：当时以为问题在工具，其实在整理的节奏。', old));
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/review';
    });
    const stage = page.locator('.review-stage');
    await expect(stage.locator('.review-card')).toContainText('当时以为问题在工具');
    const entry = stage.locator('.review-annot');
    await expect(entry.getByRole('button', { name: COPY.annotAsk })).toBeVisible();
    await page.waitForTimeout(150);
    expect(bodies).toHaveLength(0);

    await entry.getByRole('button', { name: COPY.annotAsk }).click();
    await expect(entry.locator('.annot')).toContainText('会发送给 DeepSeek（deepseek-flash）：');
    await entry.getByRole('button', { name: COPY.annotPreviewSend }).click();
    await expect(entry.locator('.annot-text')).toHaveText('过了这些天再看，你更在意哪一句？');
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain('写于 10 天前');

    await entry.locator('.annot').getByRole('button', { name: COPY.collapse }).click();
    await expect(entry.getByRole('button', { name: COPY.annotView })).toBeVisible();
    expect(await annotCount(page)).toBe(1);
    expect(bodies).toHaveLength(1);
  });
});