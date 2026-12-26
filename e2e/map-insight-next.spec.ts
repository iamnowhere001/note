import { expect, test, type Page } from '@playwright/test';
import { MAP_NEXT_COPY } from '../apps/web/src/design/mapCopy.ts';
import { sendNote, waitReady } from './helpers.ts';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, x-api-key, anthropic-version',
  'access-control-allow-methods': 'POST, OPTIONS',
};

async function setup(page: Page, content: string): Promise<string[]> {
  await page.addInitScript(() => {
    localStorage.setItem('note.llm.enabled', 'on');
    localStorage.setItem('note.llm.provider', 'deepseek');
    localStorage.setItem('note.llm.baseUrl', 'https://api.deepseek.com');
    localStorage.setItem('note.llm.model', 'deepseek-flash');
    localStorage.setItem('note.llm.apiKey', 'test-key');
  });
  const bodies: string[] = [];
  await page.route('**/chat/completions', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS });
      return;
    }
    bodies.push(request.postData() ?? '');
    await route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'mock-model', choices: [{ message: { content } }] }),
    });
  });
  await waitReady(page);
  await sendNote(page, '#读书 读《卡片笔记写作法》：记下来只是开始，愿意回头看才算数。');
  await sendNote(page, '#读书 重读《卡片笔记写作法》：旧笔记愿意回头看才算数。');
  await sendNote(page, '#产品 本地优先意味着点发送就落库，不等网络。');
  await page.evaluate(() => {
    location.hash = '#/map';
  });
  await expect(page.locator('.map-layout')).toBeVisible();
  return bodies;
}

async function ask(page: Page): Promise<void> {
  const btn = page.locator('.map-ai-btn');
  await expect(btn).toHaveText('用 AI 解读');
  await btn.click();
  await expect(page.locator('.map-badge')).toHaveText('AI 解读');
}

test.describe('地图解读 2.0（M104-10）：可以接着写', () => {
  test('解读带「可以接着写」两条，点一条复制并给已复制反馈；请求模板要求 next', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    const bodies = await setup(
      page,
      JSON.stringify({
        names: {},
        reading: '模型看到的是两片互相牵引的高地。',
        next: ['多写一页回顾。', '把读书高地补上两条新线索。'],
      }),
    );
    await ask(page);
    await expect(page.locator('.map-reading-text')).toHaveText('模型看到的是两片互相牵引的高地。');
    const next = page.locator('.map-next');
    await expect(next.locator('.map-next-title')).toHaveText(MAP_NEXT_COPY.title);
    const items = next.locator('.map-next-item');
    await expect(items).toHaveCount(2);
    await expect(items.nth(0).locator('.map-next-text')).toHaveText('多写一页回顾。');
    await expect(items.nth(0).locator('.map-next-copy')).toHaveText(MAP_NEXT_COPY.copy);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain('可以接着写');
    expect(bodies[0]).toContain('next');

    await items.nth(0).click();
    await expect(items.nth(0).locator('.map-next-copy')).toHaveText(MAP_NEXT_COPY.copied);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('多写一页回顾。');
    await expect(items.nth(1).locator('.map-next-copy')).toHaveText(MAP_NEXT_COPY.copy);
    expect(errors).toEqual([]);
  });

  test('模型只给解读（缺 next）时不显示「可以接着写」也不报错', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await setup(page, JSON.stringify({ names: {}, reading: '只有解读也可以。' }));
    await ask(page);
    await expect(page.locator('.map-reading-text')).toHaveText('只有解读也可以。');
    await expect(page.locator('.map-next')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
