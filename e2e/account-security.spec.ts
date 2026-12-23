import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import { trackErrors, waitReady } from './helpers.ts';

/**
 * 同步 · 账号与安全区（云端模式）：账号与安全已并入「同步」分类，用路由拦截模拟已登录与云端数据，
 * 验证修改密码、Passkey、API Token、删除账号的关键操作体验（实时校验、明文切换、行内二次确认、焦点归还、新 Token 聚焦全选与复制）。
 */
interface PasskeyRow {
  id: string;
  name: string;
  createdAt: number;
  lastUsedAt: number | null;
}
interface TokenRow {
  id: string;
  name: string;
  createdAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
}

const NEW_TOKEN = 'note_pat_abcdefghijklmnopqrstuvwxyz123456';
const DELETE_PASSWORD = 'my-password-123';

async function openAccount(page: Page) {
  const now = Date.now();
  let passkeys: PasskeyRow[] = [
    { id: 'pk1', name: 'MacBook Touch ID', createdAt: now - 12 * 86_400_000, lastUsedAt: now - 3 * 3_600_000 },
    { id: 'pk2', name: 'iPhone 15', createdAt: now - 30 * 86_400_000, lastUsedAt: null },
  ];
  let tokens: TokenRow[] = [
    { id: 'tk1', name: 'Raycast 快捷指令', createdAt: now - 5 * 86_400_000, lastUsedAt: now - 12 * 60_000, revokedAt: null },
    { id: 'tk2', name: '旧脚本', createdAt: now - 20 * 86_400_000, lastUsedAt: null, revokedAt: now - 86_400_000 },
  ];
  const deletedBodies: Array<Record<string, unknown>> = [];
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const method = req.method();
    if (path === '/api/v1/me') return json(route, { email: 'owner@example.com' });
    if (path === '/api/v1/auth/passkeys' && method === 'GET') return json(route, { passkeys });
    if (path === '/api/v1/auth/passkey/register/options' && method === 'POST') {
      return json(route, {
        challenge: 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY',
        rpId: 'localhost',
        rpName: 'Note',
        user: { id: 'dXNlci0x', name: 'owner@example.com', displayName: 'owner' },
        excludeCredentials: [],
        timeout: 60_000,
      });
    }
    if (path === '/api/v1/auth/passkey/register/verify' && method === 'POST') {
      const body = req.postDataJSON() as { id?: string; name?: string };
      const row: PasskeyRow = { id: body.id ?? 'pk-new', name: body.name ?? '', createdAt: now, lastUsedAt: null };
      passkeys = [row, ...passkeys];
      return json(route, { ok: true }, 201);
    }
    if (path.startsWith('/api/v1/auth/passkeys/') && method === 'DELETE') {
      const id = decodeURIComponent(path.slice('/api/v1/auth/passkeys/'.length));
      passkeys = passkeys.filter((p) => p.id !== id);
      return json(route, { ok: true });
    }
    if (path === '/api/v1/tokens' && method === 'GET') return json(route, { tokens });
    if (path === '/api/v1/tokens' && method === 'POST') {
      const body = req.postDataJSON() as { name?: string };
      const info: TokenRow = { id: 'tk3', name: body.name ?? '', createdAt: now, lastUsedAt: null, revokedAt: null };
      tokens = [info, ...tokens];
      return json(route, { token: NEW_TOKEN, info }, 201);
    }
    if (path.startsWith('/api/v1/tokens/') && method === 'DELETE') {
      const id = decodeURIComponent(path.slice('/api/v1/tokens/'.length));
      tokens = tokens.map((t) => (t.id === id ? { ...t, revokedAt: now } : t));
      return json(route, { ok: true });
    }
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

  test('通行密钥：添加按钮等待验证态、取消不算错误、成功后自动命名并提示', async ({ page }) => {
    await page.addInitScript(() => {
      const holder = window as unknown as { __webauthn?: { resolve: (v: unknown) => void; reject: (e: unknown) => void } };
      Object.defineProperty(navigator, 'credentials', {
        configurable: true,
        value: {
          get: async () => null,
          create: () => new Promise((resolve, reject) => void (holder.__webauthn = { resolve, reject })),
        },
      });
    });
    const errors = trackErrors(page);
    const { account } = await openAccount(page);
    const add = account.getByRole('button', { name: '添加通行密钥' });

    await add.click();
    await expect(account.getByRole('button', { name: '等待验证…' })).toBeDisabled();
    await page.waitForFunction(() => Boolean((window as unknown as { __webauthn?: unknown }).__webauthn));
    await page.evaluate(() => {
      (window as unknown as { __webauthn: { reject: (e: unknown) => void } }).__webauthn.reject(
        new DOMException('cancelled', 'NotAllowedError'),
      );
    });
    await expect(account.locator('.settings-feedback')).toHaveText('已取消添加通行密钥，没有做任何更改。');
    await expect(account.locator('.settings-inline-error')).toHaveCount(0);
    await expect(add).toBeEnabled();

    await page.evaluate(() => {
      delete (window as unknown as { __webauthn?: unknown }).__webauthn;
    });
    await add.click();
    await page.waitForFunction(() => Boolean((window as unknown as { __webauthn?: unknown }).__webauthn));
    await page.evaluate(() => {
      (window as unknown as { __webauthn: { resolve: (v: unknown) => void } }).__webauthn.resolve({
        id: 'cred-new',
        response: {
          clientDataJSON: new ArrayBuffer(8),
          attestationObject: new ArrayBuffer(8),
          getTransports: () => ['internal'],
        },
      });
    });
    await expect(account.locator('.settings-feedback')).toHaveText('已添加「这台设备 3」，下次可直接用它免密登录。');
    await expect(account.getByText('这台设备 3')).toHaveCount(2);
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
    await account.getByRole('button', { name: '移除' }).first().click();
    await account.locator('summary', { hasText: '连接令牌' }).click();
    await account.getByLabel('令牌名称').fill('Raycast');
    await account.getByRole('button', { name: '生成令牌' }).click();
    await account.getByRole('button', { name: '删除账号…' }).click();
    await account.getByLabel('输入当前密码以确认删除').fill('x');
    await account.getByRole('button', { name: '删除账号…' }).click();
    await expect(account.locator('.settings-revoke.is-danger')).toBeVisible();
    await page.waitForTimeout(150);
    expect(await scan()).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('通行密钥：移除改走行内确认，Esc 只退出确认并回焦，确认后立即从列表消失并聚焦添加按钮', async ({ page }) => {
    const errors = trackErrors(page);
    const { dialog, account } = await openAccount(page);
    await expect(account.getByText('MacBook Touch ID')).toBeVisible();

    await account.getByRole('button', { name: '移除' }).first().click();
    await expect(account.getByText('移除「MacBook Touch ID」后将无法再用它登录。')).toBeVisible();
    await expect(account.getByRole('button', { name: '确认移除' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    await expect(account.getByRole('button', { name: '移除' }).first()).toBeFocused();

    await account.getByRole('button', { name: '移除' }).first().click();
    await account.getByRole('button', { name: '确认移除' }).click();
    await expect(account.getByText('MacBook Touch ID')).toHaveCount(0);
    await expect(account.getByText('iPhone 15')).toBeVisible();
    await expect(account.getByRole('button', { name: '添加通行密钥' })).toBeFocused();
    expect(errors).toEqual([]);
  });

  test('API Token：新 Token 聚焦并全选、复制反馈、我已保存收起、撤销走行内确认并立即标记', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const errors = trackErrors(page);
    const { account } = await openAccount(page);
    await account.locator('summary', { hasText: '连接令牌' }).click();
    const nameInput = account.getByLabel('令牌名称');

    await nameInput.fill('Raycast');
    await account.getByRole('button', { name: '生成令牌' }).click();
    const fresh = account.getByLabel('新令牌只显示这一次，请立即复制保存：');
    await expect(fresh).toBeVisible();
    await expect(fresh).toBeFocused();
    await expect(fresh).toHaveValue(NEW_TOKEN);
    const selection = await fresh.evaluate((el) => {
      const input = el as HTMLInputElement;
      return { start: input.selectionStart, end: input.selectionEnd, length: input.value.length };
    });
    expect(selection).toEqual({ start: 0, end: NEW_TOKEN.length, length: NEW_TOKEN.length });
    await expect(nameInput).toHaveValue('');

    await account.getByRole('button', { name: '复制', exact: true }).click();
    await expect(account.getByRole('button', { name: '已复制' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(NEW_TOKEN);

    await account.getByRole('button', { name: '我已保存' }).click();
    await expect(fresh).toHaveCount(0);
    await expect(nameInput).toBeFocused();

    const targetRow = account.locator('.settings-row', { hasText: 'Raycast 快捷指令' });
    await targetRow.getByRole('button', { name: '撤销' }).click();
    await expect(account.getByText('撤销「Raycast 快捷指令」后，使用它的脚本或快捷指令会立即失效。')).toBeVisible();
    await account.getByRole('button', { name: '确认撤销' }).click();
    await expect(targetRow.getByText('已撤销')).toBeVisible();
    await expect(targetRow.getByRole('button', { name: '撤销' })).toHaveCount(0);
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