import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { RELATED_PICK_COPY as RP } from '../apps/web/src/design/relatedAiCopy.ts';
import { sendNote, trackErrors, waitReady } from './helpers.ts';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, x-api-key, anthropic-version',
  'access-control-allow-methods': 'POST, OPTIONS',
};

/** 预置大模型配置 + 可放行的延迟回复：点「停止」时请求仍挂在网络上，放行后后台照常写缓存、记用量 */
async function setupDeferred(page: Page, reply: (body: string) => string, markRelatedNotice = false) {
  await page.addInitScript((notice) => {
    localStorage.setItem('note.llm.enabled', 'on');
    localStorage.setItem('note.llm.provider', 'deepseek');
    localStorage.setItem('note.llm.baseUrl', 'https://api.deepseek.com');
    localStorage.setItem('note.llm.model', 'deepseek-flash');
    localStorage.setItem('note.llm.apiKey', 'test-key');
    if (notice) localStorage.setItem('note.llm.notice.related.v1', '1');
  }, markRelatedNotice);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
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
    await gate;
    await route.fulfill({
      status: 200,
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: 'mock-model',
        choices: [{ message: { content: reply(body) } }],
        usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 },
      }),
    });
  });
  return { bodies, release };
}

async function usageRuns(page: Page): Promise<number> {
  return page.evaluate(() => {
    const raw = localStorage.getItem('note.llm.usage.v1');
    if (!raw) return 0;
    const data = JSON.parse(raw) as { t?: number[] };
    return Array.isArray(data.t) ? Number(data.t[0] ?? 0) : 0;
  });
}

test.describe('AI 请求中可停止（M135-01）：停止等待，后台照常记用量、写缓存', () => {
  test('批注：请求中可点「停止」，迟到的结果不弹错；后台写回缓存与用量后，重试直接展示缓存且不再请求', async ({ page }) => {
    const errors = trackErrors(page);
    const { bodies, release } = await setupDeferred(page, () => '「停止之后，这一句还留得住吗？」');
    await waitReady(page);
    await sendNote(page, '#读书 卡片笔记写作法：记下来只是开始，愿意回头看才算数，重读旧笔记时才发现很多想法早就写过。');
    await sendNote(page, '#读书 重读《卡片笔记写作法》：旧笔记愿意回头看才算数，记下来只是开始。');
    await page.evaluate(() => {
      sessionStorage.removeItem('note.walk.session');
      location.hash = '#/';
    });
    await page.waitForTimeout(160);
    await page.getByRole('button', { name: '随机漫步', exact: true }).click();
    await page.getByRole('button', { name: '开始漫步', exact: true }).click();
    const muse = page.locator('.walk-muse');

    await muse.getByRole('button', { name: '请它批注' }).click();
    await muse.getByRole('button', { name: '发送并批注' }).click();
    await expect(muse.getByRole('button', { name: COPY.llmStop })).toBeVisible();
    expect(bodies).toHaveLength(1);

    // 停止等待：忙碌结束、显示已停止文案、不是错误，也没有新请求
    await muse.getByRole('button', { name: COPY.llmStop }).click();
    await expect(muse.getByRole('button', { name: COPY.llmStop })).toHaveCount(0);
    await expect(muse).toContainText(COPY.llmStopped);
    await expect(muse.locator('.annot-error')).toHaveCount(1);
    expect(bodies).toHaveLength(1);

    // 放行后台请求：界面不突然弹出结果，但本机缓存与用量都已写入
    release();
    await expect
      .poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('note.annot.v3.')).length))
      .toBe(1);
    await expect.poll(() => usageRuns(page)).toBe(1);
    await expect(muse.locator('.annot-sign.is-ai')).toHaveCount(0);

    // 重试：直接命中后台写回的缓存，不再发请求
    await muse.getByRole('button', { name: COPY.annotRetry }).click();
    await expect(muse.locator('.annot-sign.is-ai')).toHaveText('AI 批注');
    await expect(muse).toContainText('停止之后，这一句还留得住吗？');
    await expect(muse).not.toContainText(COPY.llmStopped);
    expect(bodies).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test('相关挑选：请求中可点「停止」，回到本机排序；放行后重试直接展示缓存结果且不再请求', async ({ page }) => {
    const errors = trackErrors(page);
    const { bodies, release } = await setupDeferred(page, (body) => {
      const id = /id=([^：\s\\"]+)/.exec(body)?.[1] ?? 'missing';
      return JSON.stringify({ picks: [{ id, reason: '都写到回头看' }] });
    }, true);
    await waitReady(page);
    await sendNote(page, '#读书 读《卡片笔记写作法》：记下来只是开始，愿意回头看才算数。');
    await sendNote(page, '#读书 《卡片笔记写作法》的回顾：把新笔记和旧笔记连起来，愿意回头看才算数。');
    await sendNote(page, '#产品 #生活 本地优先意味着点发送就先落库，东湖骑车的风更舒服。');

    const card = page.locator('.memo-item').filter({ hasText: '记下来只是开始' });
    await card.hover();
    await card.getByRole('button', { name: COPY.relatedButton }).click();
    const dialog = page.getByRole('dialog', { name: COPY.relatedDialogTitle });
    const pane = dialog.locator('.related-pane.is-related');
    await pane.locator('.related-pick-btn').click();
    await expect(pane.getByRole('button', { name: COPY.llmStop })).toBeVisible();
    expect(bodies).toHaveLength(1);

    await pane.getByRole('button', { name: COPY.llmStop }).click();
    await expect(pane.getByRole('button', { name: COPY.llmStop })).toHaveCount(0);
    await expect(pane).toContainText(COPY.llmStopped);
    await expect(pane.locator('.related-pick-badge')).toHaveCount(0);
    expect(bodies).toHaveLength(1);

    release();
    await expect
      .poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('note.related.ai.v1.')).length))
      .toBe(1);
    await expect.poll(() => usageRuns(page)).toBe(1);

    await pane.getByRole('button', { name: RP.retry }).click();
    await expect(pane.locator('.related-pick-badge')).toBeVisible();
    await expect(pane.locator('.memo-ai-reason')).toHaveCount(1);
    await expect(pane).not.toContainText(COPY.llmStopped);
    expect(bodies).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test('地图解读：请求中可点「停止」，放行后「再试一次」直接展示后台写回的解读且不再请求', async ({ page }) => {
    const errors = trackErrors(page);
    const { bodies, release } = await setupDeferred(page, () =>
      JSON.stringify({ names: {}, reading: '模型看到的是两片互相牵引的高地。', next: ['多写一页回顾。'] }),
    );
    await waitReady(page);
    await sendNote(page, '#读书 读《卡片笔记写作法》：记下来只是开始，愿意回头看才算数。');
    await sendNote(page, '#读书 重读《卡片笔记写作法》：旧笔记愿意回头看才算数。');
    await sendNote(page, '#产品 本地优先意味着点发送就落库，不等网络。');
    await page.evaluate(() => {
      location.hash = '#/map';
    });
    await expect(page.locator('.map-layout')).toBeVisible();

    await page.locator('.map-ai-btn').click();
    await page.getByRole('button', { name: '发送并解读' }).click();
    const reading = page.locator('.map-reading');
    await expect(reading.getByRole('button', { name: COPY.llmStop })).toBeVisible();
    expect(bodies).toHaveLength(1);

    await reading.getByRole('button', { name: COPY.llmStop }).click();
    await expect(reading.getByRole('button', { name: COPY.llmStop })).toHaveCount(0);
    await expect(reading).toContainText(COPY.llmStopped);
    await expect(reading.locator('.map-badge')).toHaveText(COPY.mapBadgeLocal);

    release();
    await expect
      .poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('note.map.ai.')).length))
      .toBe(1);
    await expect.poll(() => usageRuns(page)).toBe(1);
    await expect(reading.locator('.map-badge')).toHaveText(COPY.mapBadgeLocal);

    await reading.getByRole('button', { name: '再试一次' }).click();
    await expect(reading.locator('.map-badge')).toHaveText('AI 解读');
    await expect(page.locator('.map-reading-text')).toHaveText('模型看到的是两片互相牵引的高地。');
    await expect(reading).not.toContainText(COPY.llmStopped);
    expect(bodies).toHaveLength(1);
    expect(errors).toEqual([]);
  });
});
