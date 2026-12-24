import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import { trackErrors, waitReady } from './helpers.ts';

/**
 * 同步 · 账号与安全区（云端模式）：账号与安全已并入「同步」分类，用路由拦截模拟已登录与云端数据，
 * 验证修改密码与删除账号的关键操作体验（实时校验、明文切换、行内二次确认、焦点归还）。
 */
const DELETE_PASSWORD = 'my-password-123';

async function openAccount(page: Page) {
  const deletedBodies: Array<Record<string, unknown>> = [];
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const method = req.method();
    if (path === '/api/v1/me') return json(route, { email: 'owner@example.com' });
    if (path === '/api/v1/account/password' && method === 'POST') return json(route, { ok: true });
    if (path === '/api/v1/account' && method === 'DELETE') {
      const body = req.postDataJSON() as Record<string, unknown>;
      deletedBodies.push(body);
      if (body.password !== DELETE_PASSWORD) return json(route, { message: '当前密码不正确。' }, 401);
      return json(route, { ok: true });
    }
    if (path === '/api/v1/sync/pull') {
      return json(route, { changes: [], nextCursor: 0, hasMore: false, minCursor: 0, limits: { push: 50, pull: 50 } });
    }
    if (path === '/api/v1/sync/push') return json(route, { results: [], cursor: 0, limits: { push: 50, pull: 50 } });
    if (path === '/api/v1/sync/snapshot') {
      return json(route, { notes: [], setting: null, nextAfter: null, hasMore: false, snapshotCursor: 0, limits: { push: 50, pull: 50 } });
    }
    return json(route, { ok: true });
  });

  await page.addInitScript(() => localStorage.setItem('note.syncEnabled', '1'));
  await waitReady(page);
  await page.evaluate(() => {
    location.hash = '#/settings';
  });
  const dialog = page.getByRole('dialog', { name: '设置' });
  await dialog.getByRole('button', { name: '同步', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: '同步', level: 1 })).toBeVisible();
  const account = dialog.locator('#settings-account-security');
  await expect(account).toBeVisible();
  return { dialog, account, deletedBodies };
}

test.describe('同步 · 账号与安全', () => {
  test('修改密码：实时提示还差位数与一致性、可切换明文、Enter 提交后清空并提示', async ({ page }) => {
    const errors = trackErrors(page);
    const { account } = await openAccount(page);
    await account.getByRole('button', { name: '修改密码' }).click();
    const pw1 = account.getByLabel('新密码（至少 12 位）');
    const pw2 = account.getByLabel('再次输入新密码');
    const submit = account.getByRole('button', { name: '修改密码' });
    const status = account.locator('#account-password-status');

    await expect(submit).toBeDisabled();
    await pw1.fill('abcdef');
    await expect(status).toHaveText('还差 6 位（至少 12 位）');
    await expect(pw1).toHaveAttribute('aria-invalid', 'true');
    await pw2.fill('abcx');
    await expect(status).toHaveText('两次输入不一致。');
    await pw1.fill('abcdefghijkl');
    await pw2.fill('abcdefghijkl');
    await expect(status).toHaveText('两次输入一致。');
    await expect(pw1).toHaveAttribute('aria-invalid', 'false');
    await expect(submit).toBeEnabled();

    // 显示密码：输入框切换为明文，按钮变成「隐藏密码」且按下态同步
    await account.getByRole('button', { name: '显示密码' }).first().click();
    await expect(pw1).toHaveAttribute('type', 'text');
    await expect(account.getByRole('button', { name: '隐藏密码' }).first()).toHaveAttribute('aria-pressed', 'true');

    await pw2.press('Enter');
    await expect(status).toHaveText('密码已修改，其他设备已退出登录。');
    await expect(pw1).toHaveValue('');
    await expect(pw2).toHaveValue('');
    await expect(pw1).toHaveAttribute('type', 'password');
    await expect(submit).toBeDisabled();
    expect(errors).toEqual([]);
  });

  test('页内导航：胶囊条可跳到账号与安全并高亮，账号行「修改密码」把焦点送到新密码输入框', async ({ page }) => {
    const errors = trackErrors(page);
    const { dialog, account } = await openAccount(page);
    const nav = dialog.locator('.settings-sync-nav');
    const overview = nav.getByRole('button', { name: '同步概览' });
    const accountTab = nav.getByRole('button', { name: '账号与安全' });
    await expect(overview).toHaveAttribute('aria-current', 'location');

    await accountTab.click();
    await expect(accountTab).toHaveAttribute('aria-current', 'location');
    await expect(overview).not.toHaveAttribute('aria-current', 'location');
    await expect(dialog.getByRole('heading', { name: '账号与安全', level: 2 })).toBeVisible();

    // 已连接账号卡的「账号与安全」：页内滚到账号区、展开修改密码并把焦点落到新密码输入框
    await dialog.locator('#settings-pane').evaluate((el) => {
      el.scrollTop = 0;
    });
    await overview.click();
    const accountRow = dialog.locator('.settings-row').filter({ hasText: 'owner@example.com' });
    await accountRow.getByRole('button', { name: '账号与安全' }).click();
    await expect(accountTab).toHaveAttribute('aria-current', 'location');
    await expect(account.getByLabel('新密码（至少 12 位）')).toBeFocused();
    expect(errors).toEqual([]);
  });

  test('账号与安全各态没有 serious / critical 无障碍违规', async ({ page }) => {
    const errors = trackErrors(page);
    const { account } = await openAccount(page);
    const scan = async () => {
      const result = await new AxeBuilder({ page }).analyze();
      return result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
    };
    // 等入场动画结束再扫，避免半透明阶段的对比度误报
    await page.waitForTimeout(450);
    expect(await scan()).toEqual([]);
    await account.getByRole('button', { name: '修改密码' }).click();
    await account.getByLabel('新密码（至少 12 位）').fill('abc');
    await account.getByRole('button', { name: '删除账号…' }).click();
    await account.getByLabel('输入当前密码以确认删除').fill('x');
    await account.getByRole('button', { name: '删除账号…' }).click();
    await expect(account.locator('.settings-revoke.is-danger')).toBeVisible();
    await page.waitForTimeout(150);
    expect(await scan()).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('删除账号：页内二次确认默认聚焦取消，密码错误回焦重试，正确密码才提交', async ({ page }) => {
    const errors = trackErrors(page);
    const { dialog, account, deletedBodies } = await openAccount(page);
    await account.getByRole('button', { name: '删除账号…' }).click();
    const input = account.getByLabel('输入当前密码以确认删除');
    const start = account.getByRole('button', { name: '删除账号…' });
    const prompt = account.getByText('再确认一次：云端与本机的全部数据都会被清空，且无法恢复。');

    await expect(start).toBeDisabled();
    await input.fill('wrong-password');
    await input.press('Enter');
    await expect(prompt).toBeVisible();
    await expect(dialog.getByRole('button', { name: '取消' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect(prompt).toHaveCount(0);
    await expect(start).toBeFocused();

    await start.click();
    await account.getByRole('button', { name: '确认删除' }).click();
    await expect(account.getByText('当前密码不正确。')).toBeVisible();
    await expect(input).toBeFocused();
    await expect(prompt).toHaveCount(0);

    await input.fill(DELETE_PASSWORD);
    await input.press('Enter');
    await account.getByRole('button', { name: '确认删除' }).click();
    await expect.poll(() => deletedBodies.at(-1)).toEqual({ confirm: 'DELETE', password: DELETE_PASSWORD });
    expect(errors).toEqual([]);
  });
});