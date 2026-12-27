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
  await expect(page.locator('.map-ai-preview')).toBeVisible();
  await page.getByRole('button', { name: '发送并解读' }).click();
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

test.describe('地图解读首次发送预览与重试（M131-01）', () => {
  test('首次点击只出预览零请求：取消不发也不记，确认才发并记一次，之后再解读直接发', async ({ page }) => {
    const bodies = await setup(page, JSON.stringify({ names: {}, reading: '模型看到的是两片互相牵引的高地。' }));
    const btn = page.locator('.map-ai-btn');
    await btn.click();
    const preview = page.locator('.map-ai-preview');
    await expect(preview).toBeVisible();
    await expect(preview).toContainText('会发送给');
    await expect(preview).toContainText('地形解读：');
    await expect(preview).toContainText('高地');
    expect(bodies).toHaveLength(0);
    expect(await page.evaluate(() => localStorage.getItem('note.llm.notice.map.v1'))).toBeNull();

    // 取消：预览收起、仍无请求、未标记
    await preview.getByRole('button', { name: '取消' }).click();
    await expect(preview).toHaveCount(0);
    await expect(btn).toBeVisible();
    expect(bodies).toHaveLength(0);
    expect(await page.evaluate(() => localStorage.getItem('note.llm.notice.map.v1'))).toBeNull();

    // 再点并确认：发出一次请求并标记；换时间窗重算后地形复位，再点直接发（不重复预览）
    await btn.click();
    await expect(preview).toBeVisible();
    await preview.getByRole('button', { name: '发送并解读' }).click();
    await expect(page.locator('.map-badge')).toHaveText('AI 解读');
    expect(bodies).toHaveLength(1);
    expect(await page.evaluate(() => localStorage.getItem('note.llm.notice.map.v1'))).toBe('1');
  });

  test('失败时错误行给「再试一次」，点击重发后成 AI 解读', async ({ page }) => {
    let attempt = 0;
    await page.route('**/chat/completions', async (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: CORS });
        return;
      }
      attempt += 1;
      if (attempt === 1) {
        await route.fulfill({ status: 500, headers: CORS, contentType: 'application/json', body: JSON.stringify({ error: 'boom' }) });
        return;
      }
      await route.fulfill({
        status: 200,
        headers: { ...CORS, 'content-type': 'application/json' },
        body: JSON.stringify({ model: 'mock-model', choices: [{ message: { content: JSON.stringify({ names: {}, reading: '重试后看到了高地。' }) } }] }),
      });
    });
    await page.addInitScript(() => {
      localStorage.setItem('note.llm.enabled', 'on');
      localStorage.setItem('note.llm.provider', 'deepseek');
      localStorage.setItem('note.llm.baseUrl', 'https://api.deepseek.com');
      localStorage.setItem('note.llm.model', 'deepseek-flash');
      localStorage.setItem('note.llm.apiKey', 'test-key');
    });
    await waitReady(page);
    await sendNote(page, '#读书 读《卡片笔记写作法》：记下来只是开始，愿意回头看才算数。');
    await sendNote(page, '#读书 重读《卡片笔记写作法》：旧笔记愿意回头看才算数。');
    await page.evaluate(() => {
      location.hash = '#/map';
    });
    await expect(page.locator('.map-layout')).toBeVisible();
    await page.locator('.map-ai-btn').click();
    await page.locator('.map-ai-preview').getByRole('button', { name: '发送并解读' }).click();
    const err = page.locator('.map-ai-error');
    await expect(err).toBeVisible();
    await expect(err).toContainText('模型服务暂时不可用');
    const retry = err.getByRole('button', { name: '再试一次' });
    await expect(retry).toBeVisible();
    await retry.click();
    await expect(page.locator('.map-badge')).toHaveText('AI 解读');
    await expect(page.locator('.map-reading-text')).toHaveText('重试后看到了高地。');
    expect(attempt).toBe(2);
  });
});
