import { expect, test, type Page } from '@playwright/test';
import { sendNote, trackErrors, waitReady } from './helpers.ts';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
};

/** 拦截发往任意 OpenAI 兼容端点的请求：放行预检并返回固定模型回复，同时记录请求体 */
async function mockChatEndpoint(page: Page, reply: (body: string) => string): Promise<string[]> {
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
      body: JSON.stringify({ model: 'mock-model', choices: [{ message: { content: reply(body) } }] }),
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

test.describe('设置：AI 配置入口与基础能力（ADR-0032 / M182-01）', () => {
  test('默认关闭且缺密钥时不能开启；填好密钥后可开启、测试连接、漫步按需批注并清除缓存', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(
      page,
      '#读书 卡片笔记写作法：记下来只是开始，愿意回头看才算数，重读旧笔记时才发现很多想法早就写过。',
    );
    await sendNote(page, '#读书 重读《卡片笔记写作法》：旧笔记愿意回头看才算数，记下来只是开始。');

    const bodies = await mockChatEndpoint(page, (body) => {
      if (body.includes('连接正常')) return '连接正常';
      return '「换个角度想：旧笔记为什么值得回头？」\n这是第二行解释，不应显示。';
    });

    const dialog = await openSmartSettings(page);
    const pane = dialog.locator('#settings-pane');
    const llmSwitch = pane.getByRole('switch', { name: '启用 AI 增强' });
    await expect(pane.locator('.llm-state')).toHaveText('已关闭');
    await expect(llmSwitch).toHaveAttribute('aria-checked', 'false');
    await expect(llmSwitch).toBeDisabled();
    // 未触碰字段时不报错，而是动态指出具体缺项（只缺 API Key）并在标签旁标「待填写」；DeepSeek 预填地址与模型
    await expect(pane.locator('.llm-enable-hint')).toHaveText('还差：API Key。填好后即可打开开关。');
    await expect(pane.locator('.llm-missing-pill')).toHaveText('待填写');
    await expect(pane.locator('.llm-field-error')).toHaveCount(0);
    await expect(pane.locator('input[aria-label="API 地址"]')).toHaveValue('https://api.deepseek.com');
    await expect(pane.locator('input[aria-label="模型"]')).toHaveValue('deepseek-flash');
    await expect(pane.locator('.llm-endpoint')).toContainText('https://api.deepseek.com/chat/completions');
    await expect(pane.getByRole('button', { name: 'deepseek-flash', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // 未开启时任何外部请求都不会发出
    expect(bodies).toEqual([]);

    // 模型快选：点选另一个常用模型即可切换，再点回 deepseek-flash
    await pane.getByRole('button', { name: 'deepseek-v4-pro', exact: true }).click();
    await expect(pane.locator('input[aria-label="模型"]')).toHaveValue('deepseek-v4-pro');
    await pane.getByRole('button', { name: 'deepseek-flash', exact: true }).click();
    await expect(pane.locator('input[aria-label="模型"]')).toHaveValue('deepseek-flash');

    // 填 API Key：校验通过后开关才可用；开启后写入本机
    await pane.locator('input[aria-label="API Key"]').fill('test-key');
    await expect(llmSwitch).toBeEnabled();
    await llmSwitch.click();
    await expect(llmSwitch).toHaveAttribute('aria-checked', 'true');
    await expect(pane.locator('.llm-state')).toHaveText('已开启');
    expect(await page.evaluate(() => localStorage.getItem('note.llm.enabled'))).toBe('on');
    expect(await page.evaluate(() => localStorage.getItem('note.llm.apiKey'))).toBe('test-key');
    expect(await page.evaluate(() => localStorage.getItem('note.llm.baseUrl'))).toContain('api.deepseek.com');
    // 配置有效且已开启：表单收起为一行摘要，点「修改配置」回到表单
    await expect(pane.locator('.llm-summary')).toContainText('DeepSeek');
    await expect(pane.locator('.llm-summary')).toContainText('deepseek-flash');
    await expect(pane.locator('.llm-summary')).toContainText('••••••••');
    await expect(pane.locator('#llm-model')).toHaveCount(0);
    await pane.getByRole('button', { name: '修改配置' }).click();
    await expect(pane.locator('#llm-model')).toHaveValue('deepseek-flash');

    // 测试连接：只发固定探针，显示服务回传的模型名
    await pane.getByRole('button', { name: '测试连接' }).click();
    await expect(pane.locator('.llm-feedback')).toContainText('连接正常：mock-model');
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain('连接正常');

    // 关闭设置，进入随机漫步：AI 批注按钮出现；点击后请求模板含当前笔记、显示模型批注并写本机缓存
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      sessionStorage.removeItem('note.walk.session');
      location.hash = '#/';
    });
    await page.waitForTimeout(160);
    await page.getByRole('button', { name: '随机漫步', exact: true }).click();
    await expect(page).toHaveURL(/#\/random$/);
    await page.getByRole('button', { name: '开始漫步', exact: true }).click();
    const muse = page.locator('.walk-muse');
    await expect(muse.locator('.walk-muse-badge')).toHaveText('本机提示');
    // 首次点击先进发送预览：不立即外发；确认后才请求模板含当前笔记、显示模型批注并写本机缓存 v2
    await muse.getByRole('button', { name: '请它批注' }).click();
    await expect(muse).toContainText('会发送给 DeepSeek（deepseek-flash）：');
    await expect(muse).toContainText('这条笔记（约');
    expect(bodies).toHaveLength(1);
    await muse.getByRole('button', { name: '发送并批注' }).click();
    await expect(muse.locator('.walk-muse-badge')).toHaveText('AI 批注');
    await expect(muse).toContainText('换个角度想：旧笔记为什么值得回头？');
    await expect(muse).not.toContainText('第二行解释');
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toContain('卡片笔记写作法');
    expect(bodies[1]).toContain('只做一件事：提问');
    expect(bodies[1]).not.toContain('这是第二行解释');
    const cacheCount = await page.evaluate(
      () => Object.keys(localStorage).filter((key) => key.startsWith('note.annot.v3.')).length,
    );
    expect(cacheCount).toBe(1);

    // 回到设置清除缓存：清缓存已迁到「AI 缓存与用量」，只清 AI 缓存，配置与 API Key 保留
    const dialog2 = await openSmartSettings(page);
    const pane2 = dialog2.locator('#settings-pane');
    await expect(pane2.locator('.llm-summary')).toContainText('连接正常');
    await pane2.getByRole('button', { name: '清除 AI 批注' }).click();
    await expect(pane2.locator('.llm-cache-feedback')).toContainText('已清除 1 条 AI 批注缓存。');
    expect(
      await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('note.annot.v3.')).length),
    ).toBe(0);
    expect(await page.evaluate(() => localStorage.getItem('note.llm.apiKey'))).toBe('test-key');
    expect(errors).toEqual([]);
  });

  test('AI 配置：可保存多个模型并切换，各自地址与密钥互不覆盖；刷新保留，删除当前配置回落到其余模型', async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const dialog = await openSmartSettings(page);
    const pane = dialog.locator('#settings-pane');

    // 默认只有一个预填 DeepSeek 的配置；只有一个模型时不提供删除
    await expect(pane.locator('.llm-profile')).toHaveCount(1);
    await expect(pane.getByRole('button', { name: 'DeepSeek · deepseek-flash' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(pane.getByRole('button', { name: '删除当前配置' })).toHaveCount(0);
    await pane.locator('input[aria-label="API Key"]').fill('deepseek-key');

    // 添加第二个模型：默认预填 DeepSeek，切换服务商到智谱并填自己的密钥
    await pane.getByRole('button', { name: '添加模型' }).click();
    await expect(pane.locator('.llm-profile')).toHaveCount(2);
    await pane.getByRole('combobox', { name: '服务商' }).selectOption('zhipu');
    await pane.locator('input[aria-label="模型"]').fill('glm-5.4');
    await pane.locator('input[aria-label="API Key"]').fill('zhipu-key');
    await expect(pane.getByRole('button', { name: '智谱 GLM · glm-5.4' })).toHaveAttribute('aria-pressed', 'true');

    // 切回第一个模型：地址、模型与密钥仍是它自己的
    await pane.getByRole('button', { name: 'DeepSeek · deepseek-flash' }).click();
    await expect(pane.locator('input[aria-label="模型"]')).toHaveValue('deepseek-flash');
    await expect(pane.locator('input[aria-label="API 地址"]')).toHaveValue('https://api.deepseek.com');
    await expect(pane.locator('input[aria-label="API Key"]')).toHaveValue('deepseek-key');

    // 刷新后两个模型都还在，当前仍是 DeepSeek
    await page.reload();
    await waitReady(page);
    const dialog2 = await openSmartSettings(page);
    const pane2 = dialog2.locator('#settings-pane');
    await expect(pane2.locator('.llm-profile')).toHaveCount(2);
    await expect(pane2.getByRole('button', { name: 'DeepSeek · deepseek-flash' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // 切到智谱：当前配置镜像到旧键，供所有 AI 功能读取
    await pane2.getByRole('button', { name: '智谱 GLM · glm-5.4' }).click();
    await expect(pane2.locator('input[aria-label="API Key"]')).toHaveValue('zhipu-key');
    expect(await page.evaluate(() => localStorage.getItem('note.llm.provider'))).toBe('zhipu');
    expect(await page.evaluate(() => localStorage.getItem('note.llm.apiKey'))).toBe('zhipu-key');

    // 删除当前配置需行内确认；确认后回落到 DeepSeek
    await pane2.getByRole('button', { name: '删除当前配置' }).click();
    await expect(pane2.locator('.settings-revoke-text')).toHaveText(
      '删除「智谱 GLM · glm-5.4」？已填的 API Key 也会一起清除。',
    );
    await pane2.getByRole('button', { name: '删除', exact: true }).click();
    await expect(pane2.locator('.llm-profile')).toHaveCount(1);
    await expect(pane2.locator('input[aria-label="API Key"]')).toHaveValue('deepseek-key');
    expect(await page.evaluate(() => localStorage.getItem('note.llm.provider'))).toBe('deepseek');
    await expect(pane2.getByRole('button', { name: '删除当前配置' })).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('切换服务商会换上新预填地址与模型，并清空旧密钥避免误发给新端点', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const dialog = await openSmartSettings(page);
    const pane = dialog.locator('#settings-pane');
    await pane.locator('input[aria-label="API Key"]').fill('old-deepseek-key');
    await pane.getByRole('combobox', { name: '服务商' }).selectOption('zhipu');
    await expect(pane.locator('.llm-feedback')).toContainText('已切换服务商，并清空原来的 API Key');
    await expect(pane.locator('input[aria-label="API Key"]')).toHaveValue('');
    await expect(pane.locator('input[aria-label="API 地址"]')).toHaveValue('https://open.bigmodel.cn/api/paas/v4');
    await expect(pane.locator('input[aria-label="模型"]')).toHaveValue('glm-5.4');
    expect(await page.evaluate(() => localStorage.getItem('note.llm.apiKey'))).toBe('');
    expect(await page.evaluate(() => localStorage.getItem('note.llm.provider'))).toBe('zhipu');
    // 自定义服务商不展示常用模型与官方密钥链接
    await pane.getByRole('combobox', { name: '服务商' }).selectOption('custom');
    await expect(pane.locator('.llm-model-quick')).toHaveCount(0);
    await expect(pane.locator('.llm-key-link')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('开关关闭时也可以先测；测试通过后可就地立即启用，回车也能触发测试', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const bodies = await mockChatEndpoint(page, () => '连接正常');
    const dialog = await openSmartSettings(page);
    const pane = dialog.locator('#settings-pane');
    await expect(pane.locator('.llm-state')).toHaveText('已关闭');
    await pane.locator('input[aria-label="API Key"]').fill('test-key');
    // 回车等同点击「测试连接」
    await pane.locator('input[aria-label="API Key"]').press('Enter');
    await expect(pane.locator('.llm-feedback')).toContainText('连接正常：mock-model');
    await expect(pane.locator('.llm-state')).toHaveText('已关闭');
    expect(bodies).toHaveLength(1);
    // 测试通过后不必回到顶部开关：直接点「立即启用」
    const enableNow = pane.getByRole('button', { name: '立即启用' });
    await expect(enableNow).toBeVisible();
    await enableNow.click();
    await expect(pane.getByRole('switch', { name: '启用 AI 增强' })).toHaveAttribute('aria-checked', 'true');
    await expect(pane.locator('.llm-state')).toHaveText('已开启');
    expect(await page.evaluate(() => localStorage.getItem('note.llm.enabled'))).toBe('on');
    expect(errors).toEqual([]);
  });

  test('开启后地图可按需用 AI 解读；关掉开关后入口隐藏', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '#读书 卡片笔记写作法：记下来只是开始，愿意回头看才算数。');
    await sendNote(page, '#读书 重读《卡片笔记写作法》：旧笔记愿意回头看才算数。');
    await sendNote(page, '#产品 本地优先意味着点发送就落库，不等网络。');

    const bodies = await mockChatEndpoint(page, () =>
      JSON.stringify({ names: {}, reading: '模型看到的是两片互相牵引的高地。' }),
    );

    // 先在设置里显式配置并开启
    const dialog = await openSmartSettings(page);
    const pane = dialog.locator('#settings-pane');
    await pane.locator('input[aria-label="API Key"]').fill('test-key');
    await pane.getByRole('switch', { name: '启用 AI 增强' }).click();
    await expect(pane.locator('.llm-state')).toHaveText('已开启');
    await page.keyboard.press('Escape');

    await page.evaluate(() => {
      location.hash = '#/map';
    });
    await expect(page.locator('.map-layout')).toBeVisible();
    await expect(page.locator('.map-badge')).toHaveText('本机推演');
    const ask = page.locator('.map-ai-btn');
    await expect(ask).toHaveText('用 AI 解读');
    await ask.click();
    await expect(page.locator('.map-ai-preview')).toBeVisible();
    await page.locator('.map-ai-preview').getByRole('button', { name: '发送并解读' }).click();
    await expect(page.locator('.map-badge')).toHaveText('AI 解读');
    await expect(page.locator('.map-reading-text')).toHaveText('模型看到的是两片互相牵引的高地。');
    await expect(page.locator('.map-next')).toHaveCount(0);
    await expect(page.locator('.map-ai-btn')).toHaveCount(0);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain('只输出 JSON');

    // 关掉开关：地图入口立即隐藏
    const dialog2 = await openSmartSettings(page);
    const pane2 = dialog2.locator('#settings-pane');
    await pane2.getByRole('switch', { name: '启用 AI 增强' }).click();
    await expect(pane2.locator('.llm-state')).toHaveText('已关闭');
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      location.hash = '#/map';
    });
    await expect(page.locator('.map-layout')).toBeVisible();
    await expect(page.locator('.map-ai-btn')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
