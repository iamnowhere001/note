import { expect, test, type Page } from '@playwright/test';
import { sendNote, trackErrors, waitReady } from './helpers.ts';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
};

/** 预置本机大模型配置（开启 + 填好 Key），并拦截发往任意 OpenAI 兼容端点的请求：按队列回固定模型回复 */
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

async function enterWalk(page: Page) {
  await page.evaluate(() => {
    sessionStorage.removeItem('note.walk.session');
    location.hash = '#/';
  });
  await page.waitForTimeout(160);
  await page.getByRole('button', { name: '随机漫步', exact: true }).click();
  await expect(page).toHaveURL(/#\/random$/);
  await page.getByRole('button', { name: '开始漫步', exact: true }).click();
  return page.locator('.walk-muse');
}

test.describe('AI 批注：页边朱批、关于批注、再问一句与关闭即消失（ADR-0033）', () => {
  test('首次预览只拦一次；再问替换旧批注；关于浮层可 Esc 归还焦点；去设置关开关后缓存批注消失、再开恢复；清除单条', async ({
    page,
  }) => {
    const errors = trackErrors(page);
    const bodies = await setupLlm(page, [
      '「这句话反过来也成立吗？」',
      '「如果换一年后再读，你还会这么写吗？」',
      '「这次直接问，不再预览吗？」',
    ]);
    await waitReady(page);
    await sendNote(
      page,
      '#读书 卡片笔记写作法：记下来只是开始，愿意回头看才算数，重读旧笔记时才发现很多想法早就写过。',
    );
    await sendNote(page, '#读书 重读《卡片笔记写作法》：旧笔记愿意回头看才算数，记下来只是开始。');

    const muse = await enterWalk(page);
    await expect(muse.locator('.walk-muse-badge')).toHaveText('本机提示');
    await expect(muse.locator('.annot-sign.is-ai')).toHaveCount(0);

    // 首次点击：先出预览（不立即外发），取消后不请求
    await muse.getByRole('button', { name: '请它批注' }).click();
    await expect(muse).toContainText('会发送给 DeepSeek（deepseek-flash）：');
    await expect(muse).toContainText('这条笔记（约');
    expect(bodies).toHaveLength(0);
    await muse.getByRole('button', { name: '取消' }).click();
    await expect(muse).not.toContainText('会发送给 DeepSeek');
    expect(bodies).toHaveLength(0);
    await expect(muse.locator('.walk-muse-badge')).toHaveText('本机提示');

    // 确认发送：呈现页边批注（署名签 + 模型名 + 动作），写本机缓存 v2
    await muse.getByRole('button', { name: '请它批注' }).click();
    await muse.getByRole('button', { name: '发送并批注' }).click();
    await expect(muse.locator('.annot-sign.is-ai')).toHaveText('AI 批注');
    await expect(muse).toContainText('这句话反过来也成立吗？');
    await expect(muse.locator('.annot-model')).toHaveText('mock-model');
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain('只做一件事：提问');
    expect(
      await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('note.annot.v3.')).length),
    ).toBe(1);

    // 关于批注浮层：三行信条 + 本次模型/相对时间；Esc 关闭并把焦点还给署名签
    const badge = muse.locator('.annot-sign.is-ai');
    await badge.click();
    const about = page.getByRole('dialog', { name: '关于批注' });
    await expect(about).toBeVisible();
    await expect(about).toContainText('它只提一句问题，不替你改写、总结或续写。');
    await expect(about).toContainText('它不属于笔记：不会写进正文，不进导出、同步与备份。');
    await expect(about).toContainText('正文改了就失效，清掉就消失；不需要它时，关掉 AI 增强即可。');
    await expect(about.locator('.annot-about-meta')).toContainText('本次：mock-model · 刚刚');
    await page.keyboard.press('Escape');
    await expect(about).toHaveCount(0);
    await expect(badge).toBeFocused();

    // 再问一句：携带上一句并替换旧批注；仍只保留一条缓存
    await muse.getByRole('button', { name: '再问一句' }).click();
    await expect(muse).toContainText('如果换一年后再读，你还会这么写吗？');
    await expect(muse).not.toContainText('这句话反过来也成立吗？');
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toContain('上一句批注');
    expect(bodies[1]).toContain('这句话反过来也成立吗？');
    expect(
      await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('note.annot.v3.')).length),
    ).toBe(1);

    // 看本机提示 / 回到批注：切换不删缓存
    await muse.getByRole('button', { name: '看本机提示' }).click();
    await expect(muse.locator('.walk-muse-badge')).toHaveText('本机提示');
    await muse.getByRole('button', { name: '回到批注' }).click();
    await expect(muse.locator('.annot-sign.is-ai')).toHaveText('AI 批注');
    await expect(muse).toContainText('如果换一年后再读，你还会这么写吗？');

    // 从「关于批注」去设置 › 智能（深链），关闭总开关后回到漫步：缓存批注与署名签都消失、零请求
    await badge.click();
    await page.getByRole('dialog', { name: '关于批注' }).getByRole('button', { name: '去设置 › 智能' }).click();
    const settings = page.getByRole('dialog', { name: '设置' });
    await expect(settings.getByRole('heading', { name: 'AI 配置' })).toBeVisible();
    await expect(settings).toContainText(
      '接入你自己的 OpenAI 兼容服务，用于单卡与对读批注、周记批注、认知地图解读、文档 AI、相关笔记挑选、标签建议与本周一页；不开启就不会发出任何外部请求。',
    );
    const llmSwitch = settings.locator('#settings-pane').getByRole('switch', { name: '启用 AI 增强' });
    await expect(llmSwitch).toHaveAttribute('aria-checked', 'true');
    await llmSwitch.click();
    await expect(llmSwitch).toHaveAttribute('aria-checked', 'false');
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/#\/random$/);
    const museAgain = page.locator('.walk-muse');
    await expect(museAgain.locator('.annot-sign.is-ai')).toHaveCount(0);
    await expect(museAgain).not.toContainText('如果换一年后再读');
    await expect(museAgain.locator('.walk-muse-badge')).toHaveText('本机提示');
    await expect(museAgain.getByRole('button', { name: '请它批注' })).toHaveCount(0);
    expect(bodies).toHaveLength(2);

    // 重新打开开关：缓存批注恢复显示；清除这条批注后回到本机提示，缓存归零
    await page.evaluate(() => {
      location.hash = '#/settings/smart';
    });
    const llmSwitch2 = settings.locator('#settings-pane').getByRole('switch', { name: '启用 AI 增强' });
    await expect(llmSwitch2).toHaveAttribute('aria-checked', 'false');
    await llmSwitch2.click();
    await expect(llmSwitch2).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Escape');
    const museBack = page.locator('.walk-muse');
    await expect(museBack.locator('.annot-sign.is-ai')).toHaveText('AI 批注');
    await expect(museBack).toContainText('如果换一年后再读，你还会这么写吗？');

    await museBack.locator('.annot-sign.is-ai').click();
    await page.getByRole('dialog', { name: '关于批注' }).getByRole('button', { name: '清除这条批注' }).click();
    await expect(museBack.locator('.annot-sign.is-ai')).toHaveCount(0);
    await expect(museBack.locator('.walk-muse-badge')).toHaveText('本机提示');
    expect(
      await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('note.annot.v3.')).length),
    ).toBe(0);

    // 预览每设备只拦一次：清除后再点「请它批注」直接发送，不再出现预览
    await museBack.getByRole('button', { name: '请它批注' }).click();
    await expect(museBack).not.toContainText('会发送给 DeepSeek');
    await expect(museBack).toContainText('这次直接问，不再预览吗？');
    expect(bodies).toHaveLength(3);
    expect(errors).toEqual([]);
  });

  test('沉默哨兵：中性显示「这一次没有批注。」、不写缓存、不显示错误色与错误提示', async ({ page }) => {
    const errors = trackErrors(page);
    await setupLlm(page, ['无']);
    await waitReady(page);
    await sendNote(page, '#日常 今天背了 30 个单词，晚上散步二十分钟，回来洗了衣服。');
    await sendNote(page, '#日常 明天记得把书还给图书馆，顺便买牛奶和三明治。');
    const muse = await enterWalk(page);
    await muse.getByRole('button', { name: '请它批注' }).click();
    await muse.getByRole('button', { name: '发送并批注' }).click();
    await expect(muse).toContainText('这一次没有批注。');
    await expect(muse.locator('.annot-sign.is-ai')).toHaveCount(0);
    await expect(muse.locator('.annot-error')).toHaveCount(0);
    await expect(muse.locator('.walk-muse-badge')).toHaveCount(0);
    expect(
      await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('note.annot.v3.')).length),
    ).toBe(0);
    await expect(muse.getByRole('button', { name: '看本机提示' })).toBeVisible();
    expect(errors).toEqual([]);
  });
});
