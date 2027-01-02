import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { AI_VISIBILITY_COPY } from '../apps/web/src/design/aiVisibilityCopy.ts';
import { waitReady } from './helpers.ts';

/** 记录发往本机之外的请求：状态卡、引导、单价估算与提醒都只读本机，不得产生任何对外请求 */
function trackExternal(page: Page): string[] {
  const external: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (
      !url.startsWith('http://127.0.0.1') &&
      !url.startsWith('http://localhost') &&
      !url.startsWith('data:') &&
      !url.startsWith('blob:')
    ) {
      external.push(url);
    }
  });
  return external;
}

async function openSmartSettings(page: Page) {
  await page.evaluate(() => {
    location.hash = '#/settings';
  });
  const dialog = page.getByRole('dialog', { name: '设置' });
  await dialog.locator('.settings-rail').getByRole('button', { name: '智能', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: COPY.llmGroup })).toBeVisible();
  return dialog;
}

test.describe('设置 › 智能：AI 状态卡与一次性试用引导（M175-01）', () => {
  test('顶部状态卡三态齐全：未配置 → 去配置滚到 AI 配置区 → 填好密钥变成已配置未开启 → 开启后已就绪并出试用引导，知道了就本机记住不再出现', async ({
    page,
  }) => {
    const external = trackExternal(page);
    await waitReady(page);
    const dialog = await openSmartSettings(page);
    const pane = dialog.locator('#settings-pane');
    const status = pane.locator('.ai-status-card');

    // 1) 未配置
    await expect(status).toBeVisible();
    await expect(status.locator('.ai-state')).toHaveText(AI_VISIBILITY_COPY.stateUnconfigured);
    await expect(status.locator('.ai-status-desc')).toHaveText(AI_VISIBILITY_COPY.descUnconfigured);
    const configureBtn = status.getByRole('button', { name: AI_VISIBILITY_COPY.actionConfigure });
    await expect(configureBtn).toBeVisible();
    await expect(pane.locator('.ai-guide')).toHaveCount(0);

    // 2) 「去配置」把 AI 配置区滚进视野
    await pane.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await configureBtn.click();
    await expect
      .poll(async () => {
        const paneBox = await pane.boundingBox();
        const headBox = await dialog.getByRole('heading', { name: COPY.llmGroup }).boundingBox();
        return !!paneBox && !!headBox && headBox.y >= paneBox.y - 1 && headBox.y < paneBox.y + paneBox.height - 48;
      })
      .toBe(true);

    // 3) 填好密钥但没开开关：已配置 · 未开启 + 去开启（此时还没有引导）
    await pane.locator('input[aria-label="API Key"]').fill('sk-test-m17501');
    await expect(status.locator('.ai-state')).toHaveText(AI_VISIBILITY_COPY.stateOff);
    await expect(status.locator('.ai-status-desc')).toHaveText(AI_VISIBILITY_COPY.descOff);
    await expect(status.getByRole('button', { name: AI_VISIBILITY_COPY.actionEnable })).toBeVisible();
    await expect(pane.locator('.ai-guide')).toHaveCount(0);

    // 4) 打开开关：已就绪 + 一次性试用引导
    await pane.getByRole('switch', { name: COPY.llmSwitchLabel }).click();
    await expect(status.locator('.ai-state')).toHaveText(AI_VISIBILITY_COPY.stateOn);
    await expect(status.locator('.ai-status-desc')).toHaveText(AI_VISIBILITY_COPY.usageZero);
    const guide = pane.locator('.ai-guide');
    await expect(guide).toBeVisible();
    await expect(guide).toContainText(AI_VISIBILITY_COPY.guideDesc);
    await expect(guide.getByRole('button', { name: AI_VISIBILITY_COPY.guideDismiss })).toBeVisible();

    // 5) 知道了：本机记住，重开设置不再出现
    await guide.getByRole('button', { name: AI_VISIBILITY_COPY.guideDismiss }).click();
    await expect(pane.locator('.ai-guide')).toHaveCount(0);
    await page.reload();
    await waitReady(page);
    const dialog2 = await openSmartSettings(page);
    await expect(dialog2.locator('.ai-status-card .ai-state')).toHaveText(AI_VISIBILITY_COPY.stateOn);
    await expect(dialog2.locator('.ai-guide')).toHaveCount(0);

    expect(external).toEqual([]);
  });
});

test.describe('设置 › 智能：用量月度摘要、自填单价估算与月提醒（M175-01）', () => {
  test('已就绪显示本月次数与 tokens；填单价即时估算、填提醒线即时软提醒；清空即取消；全程不联网', async ({ page }) => {
    const external = trackExternal(page);
    await waitReady(page);
    await page.evaluate(() => {
      localStorage.setItem('note.llm.provider', 'deepseek');
      localStorage.setItem('note.llm.baseUrl', 'https://api.deepseek.com');
      localStorage.setItem('note.llm.model', 'deepseek-flash');
      localStorage.setItem('note.llm.apiKey', 'sk-test-m17501');
      localStorage.setItem('note.llm.enabled', 'on');
      localStorage.setItem('note.ai.guideDismissed.v1', 'on');
      const d = new Date();
      const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      localStorage.setItem('note.llm.usage.v1', JSON.stringify({ v: 1, m: month, t: [3, 1200000, 1], k: {}, d: {} }));
    });
    await waitReady(page);
    const dialog = await openSmartSettings(page);
    const pane = dialog.locator('#settings-pane');
    const status = pane.locator('.ai-status-card');

    await expect(status.locator('.ai-state')).toHaveText(AI_VISIBILITY_COPY.stateOn);
    await expect(status.locator('.ai-status-desc')).toHaveText('本月 3 次 · 约 1,200,000 tokens');

    const budget = pane.locator('.ai-budget-row');
    const priceInput = budget.locator('input[aria-label="单价（元 / 百万 tokens）"]');
    const alertInput = budget.locator('input[aria-label="月提醒线（次）"]');
    await expect(budget.locator('.ai-budget-estimate')).toHaveText('填一个单价，就能估算本月大概花了多少');
    await expect(budget.locator('.ai-budget-alert')).toHaveCount(0);

    // 自填单价：1,200,000 tokens × 2 元 / 百万 ≈ ¥2.40，状态卡同步带出
    await priceInput.fill('2');
    await expect(budget.locator('.ai-budget-estimate')).toHaveText('本月估算 ¥2.40');
    await expect(status.locator('.ai-status-desc')).toHaveText('本月 3 次 · 约 1,200,000 tokens · 本月估算 ¥2.40');

    // 月提醒线：本月 3 次 ≥ 2 次，状态卡与预算行都出软提醒（不弹窗、不阻断）
    await alertInput.fill('2');
    await expect(status.locator('.ai-status-alert')).toHaveText('本月已用 3 次，到了你设的提醒线（2 次）');
    await expect(budget.locator('.ai-budget-alert')).toHaveText('本月已用 3 次，到了你设的提醒线（2 次）');
    await expect(budget.locator('.ai-budget-alert')).toHaveClass(/is-hit/);

    // 提醒线抬到 5 次：主提示消失，预算行只说当前进度
    await alertInput.fill('5');
    await expect(status.locator('.ai-status-alert')).toHaveCount(0);
    await expect(budget.locator('.ai-budget-alert')).toHaveText('本月已用 3 次 · 月提醒线 5 次');
    await alertInput.fill('2');

    // 重开设置：单价、提醒线与估算都还在（本机偏好持久化）
    await page.reload();
    await waitReady(page);
    const dialog2 = await openSmartSettings(page);
    const pane2 = dialog2.locator('#settings-pane');
    await expect(pane2.locator('.ai-budget-input').first()).toHaveValue('2');
    await expect(pane2.locator('.ai-budget-estimate')).toHaveText('本月估算 ¥2.40');
    await expect(pane2.locator('.ai-status-alert')).toHaveText('本月已用 3 次，到了你设的提醒线（2 次）');

    // 清空即取消：估算回到未填提示，软提醒消失，状态卡回到只有用量
    await pane2.locator('input[aria-label="单价（元 / 百万 tokens）"]').fill('');
    await pane2.locator('input[aria-label="月提醒线（次）"]').fill('');
    await expect(pane2.locator('.ai-budget-estimate')).toHaveText('填一个单价，就能估算本月大概花了多少');
    await expect(pane2.locator('.ai-budget-alert')).toHaveCount(0);
    await expect(pane2.locator('.ai-status-desc')).toHaveText('本月 3 次 · 约 1,200,000 tokens');

    expect(external).toEqual([]);
  });
});
