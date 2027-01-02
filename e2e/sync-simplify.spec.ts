import { expect, test, type Page, type Route } from '@playwright/test';
import { trackErrors, waitReady } from './helpers.ts';

/**
 * 同步设置页简化（普通用户视角）：登录 note 账号是主路径；已登录页直接展示「服务器状态」，不再折叠；
 * 账号与安全默认只露出入口（修改密码 / 删除账号…），按需展开。
 */
const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const HEALTH = {
  name: 'note',
  protocol: 3,
  minProtocol: 3,
  needsSetup: false,
  version: '0.1.5',
  runtime: 'worker+d1',
  region: 'LAX',
};

async function openSyncSettings(page: Page) {
  await page.addInitScript(() => localStorage.setItem('note.syncEnabled', '1'));
  await waitReady(page);
  await page.evaluate(() => {
    location.hash = '#/settings';
  });
  const dialog = page.getByRole('dialog', { name: '设置' });
  await dialog.getByRole('button', { name: '同步', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: '同步', level: 1 })).toBeVisible();
  return dialog;
}

test.describe('同步 · 简化账号与设置', () => {
  test('未登录：开启云同步直接出现「登录 note 账号」，技术细节折叠在连接设置里', async ({ page }) => {
    const errors = trackErrors(page);
    await page.route('**/api/v1/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/v1/health') return json(route, HEALTH);
      if (path === '/api/v1/me') return json(route, { message: '未登录' }, 401);
      return json(route, { ok: true });
    });
    const dialog = await openSyncSettings(page);
    await expect(dialog.getByRole('heading', { name: '登录 note 账号', level: 2 })).toBeVisible();
    await expect(dialog.getByLabel('邮箱')).toBeVisible();
    await expect(dialog.getByLabel('密码')).toBeVisible();
    await expect(dialog.getByRole('button', { name: '登录并同步' })).toBeVisible();
    await expect(dialog.getByText(/Worker · D1|Cloudflare D1/)).toHaveCount(0);

    await dialog.locator('summary', { hasText: '连接设置' }).click();
    await expect(dialog.getByLabel('同步服务地址')).toBeVisible();
    await expect(dialog.getByLabel('连接链接')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('登录失效：登录区顶部说明本机笔记仍在与待同步条数，重新登录后自动继续', async ({ page }) => {
    const errors = trackErrors(page);
    await page.addInitScript(() => {
      localStorage.setItem('note.syncEnabled', '1');
      localStorage.setItem('note.syncSessionExpired', '1');
    });
    await page.route('**/api/v1/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/v1/health') return json(route, HEALTH);
      if (path === '/api/v1/me') return json(route, { message: '未登录' }, 401);
      return json(route, { ok: true });
    });
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    const dialog = page.getByRole('dialog', { name: '设置' });
    await dialog.getByRole('button', { name: '同步', exact: true }).click();
    await expect(dialog.getByRole('heading', { name: '登录 note 账号', level: 2 })).toBeVisible();
    const alert = dialog.getByRole('alert');
    await expect(alert).toContainText('登录已失效');
    await expect(alert).toContainText('本机笔记都还在');
    await expect(alert).toContainText('重新登录后会自动继续');
    expect(errors).toEqual([]);
  });

  test('登录失效：顶栏错误横幅不隐藏，提供「重新登录」动作并进入同步设置', async ({ page }) => {
    const errors = trackErrors(page);
    await page.addInitScript(() => localStorage.setItem('note.syncEnabled', '1'));
    await page.route('**/api/v1/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/v1/health') return json(route, HEALTH);
      if (path === '/api/v1/me') return json(route, { email: 'owner@example.com' });
      if (path === '/api/v1/sync' || path.startsWith('/api/v1/sync/')) {
        return json(route, { error: 'unauthorized', message: '登录已失效' }, 401);
      }
      if (path === '/api/v1/devices') return json(route, { devices: [] });
      return json(route, { ok: true });
    });
    await waitReady(page);
    const alert = page.getByRole('alert').first();
    await expect(alert).toContainText('登录已失效');
    await page.getByRole('button', { name: '重新登录', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '设置' });
    await expect(dialog.getByRole('heading', { name: '同步', level: 1 })).toBeVisible();
    await expect(dialog.getByRole('alert')).toContainText('本机笔记都还在');
    expect(errors).toEqual([]);
  });

  test('未初始化：直接引导「创建 note 账号」，部署口令默认收起', async ({ page }) => {
    await page.route('**/api/v1/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/v1/health') return json(route, { ...HEALTH, needsSetup: true });
      if (path === '/api/v1/me') return json(route, { message: '未登录' }, 401);
      return json(route, { ok: true });
    });
    const dialog = await openSyncSettings(page);
    await expect(dialog.getByRole('heading', { name: '创建 note 账号', level: 2 })).toBeVisible();
    await expect(dialog.getByRole('button', { name: '创建账号并开始同步' })).toBeVisible();
    await expect(dialog.getByLabel('部署口令（可选）')).toBeHidden();
    await dialog.locator('summary', { hasText: '需要填写部署口令？' }).click();
    await expect(dialog.getByLabel('部署口令（可选）')).toBeVisible();
  });

  test('已登录：账号卡与添加新设备优先，服务器状态直接展示，账号安全默认折叠', async ({ page }) => {
    const errors = trackErrors(page);
    const now = Date.now();
    await page.route('**/api/v1/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/v1/health') return json(route, HEALTH);
      if (path === '/api/v1/me') return json(route, { email: 'owner@example.com' });
      if (path === '/api/v1/devices') {
        return json(route, {
          devices: [
            {
              id: 'dev-1',
              name: '这台 Mac',
              platform: 'desktop',
              last_seen_at: now,
              last_cursor: 12,
              created_at: now,
              revoked_at: null,
            },
            {
              id: 'dev-2',
              name: 'Mac 浏览器',
              platform: 'web',
              last_seen_at: now - 3 * 86_400_000,
              last_cursor: 8,
              created_at: now - 86_400_000,
              revoked_at: null,
            },
          ],
        });
      }
      if (path === '/api/v1/usage') {
        return json(route, {
          notes: 12,
          deletedNotes: 0,
          attachments: 1,
          attachmentBytes: 2048,
          approxDbBytes: 1024 * 1024,
          limitBytes: 5 * 1024 ** 3,
          freeTierNote: '按 Cloudflare D1 免费层约 5 GB 估算',
        });
      }
      if (path === '/api/v1/sync/pull') {
        return json(route, {
          changes: [],
          nextCursor: 0,
          hasMore: false,
          minCursor: 0,
          limits: { push: 50, pull: 50 },
        });
      }
      if (path === '/api/v1/pair/start') {
        return json(route, {
          link: 'https://note.example.workers.dev/pair#note_pair_test',
          token: 'pair-token',
          expiresAt: now + 600_000,
        });
      }
      if (path === '/api/v1/sync/push') return json(route, { results: [], cursor: 0, limits: { push: 50, pull: 50 } });
      if (path === '/api/v1/sync/snapshot') {
        return json(route, {
          notes: [],
          setting: null,
          nextAfter: null,
          hasMore: false,
          snapshotCursor: 0,
          limits: { push: 50, pull: 50 },
        });
      }
      return json(route, { ok: true });
    });
    const dialog = await openSyncSettings(page);
    await expect(dialog.getByText('管理登录设备、云端备份与账号安全。')).toBeVisible();
    await expect(dialog.getByText('owner@example.com')).toBeVisible();
    await expect(dialog.getByRole('button', { name: '立即同步' })).toBeVisible();
    const accountRow = dialog.locator('.settings-row').filter({ hasText: 'owner@example.com' });
    await expect(accountRow.getByRole('button', { name: '账号与安全' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: '添加新设备' })).toBeVisible();
    // 「服务器状态」直接展示（含主机、版本/延迟、用量、连接信息），不再折叠进「连接信息与用量」
    await expect(dialog.locator('summary', { hasText: '连接信息与用量' })).toHaveCount(0);
    await expect(dialog.getByRole('heading', { name: '服务器状态' })).toBeVisible();
    await expect(dialog.getByText(/Worker · D1/).first()).toBeVisible();
    await expect(dialog.getByText('已用空间')).toBeVisible();

    // 账号与安全：默认只有入口，不直接摊开表单；连接令牌已下线（ADR-0048）
    const account = dialog.locator('#settings-account-security');
    await expect(account.getByLabel('新密码（至少 12 位）')).toHaveCount(0);
    await expect(account.locator('summary', { hasText: '连接令牌' })).toHaveCount(0);
    await expect(account.getByLabel('输入当前密码以确认删除')).toHaveCount(0);
    await expect(account.getByRole('button', { name: '修改密码' })).toBeVisible();
    await expect(account.getByRole('button', { name: '删除账号…' })).toBeVisible();

    // 排版逻辑：添加新设备收进「设备」分组头（与登录设备列表同组）；离线导出只在「备份与迁移」保留一处
    const devices = dialog.locator('#settings-sync-devices');
    const backup = dialog.locator('#settings-sync-backup');
    await expect(devices.getByRole('button', { name: '添加新设备' })).toBeVisible();
    // 设备行：名称已写明平台时不再重复平台；通用名保留平台；移除为文字按钮
    const webDevice = devices.locator('.settings-row').filter({ hasText: 'Mac 浏览器' });
    await expect(webDevice).toContainText('最近活跃：');
    await expect(webDevice).not.toContainText('网页端');
    await expect(webDevice.getByRole('button', { name: '移除', exact: true })).toBeVisible();
    const desktopDevice = devices.locator('.settings-row').filter({ hasText: '这台 Mac' });
    await expect(desktopDevice).toContainText('桌面端 · 最近活跃：');
    await expect(backup.getByRole('button', { name: '立即备份' })).toBeVisible();
    await expect(backup.getByText('备一份恢复文件（可选）')).toHaveCount(0);
    await expect(backup.getByRole('button', { name: '导出备份…' })).toHaveCount(0);
    await expect(dialog.locator('.settings-recovery')).toHaveCount(0);

    // 点「添加新设备」在设备列表上方展开配对链接（标题 + 链接 + 复制按钮），不再单独占一个分组
    await devices.getByRole('button', { name: '添加新设备' }).click();
    await expect(devices.getByText('在另一台设备上登录')).toBeVisible();
    await expect(devices.locator('code.settings-url')).toContainText('note_pair_test');
    await expect(devices.getByRole('button', { name: '复制链接' })).toBeVisible();

    // 服务器状态卡片在云端备份之后、账号与安全之前，默认可见
    const serverGroup = dialog.locator('.settings-group', { hasText: '服务器状态' });
    await expect(serverGroup.getByText('服务器状态')).toBeVisible();
    await expect(serverGroup.getByText('已用空间')).toBeVisible();

    // 同步页内胶囊导航与账号分章标题已移除，账号与安全表单仍可直接操作
    await expect(dialog.locator('.settings-sync-nav')).toHaveCount(0);
    await expect(dialog.locator('.settings-chapter-head')).toHaveCount(0);
    await expect(account.getByRole('button', { name: '修改密码' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('同步中断（M196-01）：失败横幅按原因说明并带待同步条数，点「重试」立即再同步', async ({ page }) => {
    const errors = trackErrors(page);
    let syncCalls = 0;
    await page.addInitScript(() => localStorage.setItem('note.syncEnabled', '1'));
    await page.route('**/api/v1/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/v1/health') return json(route, HEALTH);
      if (path === '/api/v1/me') return json(route, { email: 'owner@example.com' });
      if (path === '/api/v1/sync/snapshot') {
        return json(route, {
          notes: [],
          setting: null,
          nextAfter: null,
          hasMore: false,
          snapshotCursor: 0,
          limits: { push: 50, pull: 50 },
        });
      }
      if (path === '/api/v1/sync') {
        syncCalls += 1;
        return json(route, { error: 'unavailable', message: '维护中' }, 503);
      }
      if (path === '/api/v1/devices') return json(route, { devices: [] });
      return json(route, { ok: true });
    });
    await waitReady(page);
    const banner = page.getByRole('alert').first();
    await expect(banner).toContainText('同步服务暂时不可用，稍后会自动重试');
    await expect(banner).not.toContainText('条待同步');

    // 写一条本地卡片后自动同步再次失败：横幅带上待同步条数
    const composer = page.locator('[aria-label="笔记内容"][contenteditable]');
    await composer.click();
    await composer.fill('同步失败提示带待同步条数');
    await composer.press('Escape');
    await composer.press('Meta+Enter');
    await expect(page.getByRole('alert').first()).toContainText('同步服务暂时不可用，稍后会自动重试 · 1 条待同步');
    const before = syncCalls;
    await page.getByRole('alert').first().getByRole('button', { name: '重试' }).click();
    await expect.poll(() => syncCalls).toBeGreaterThan(before);
    expect(errors).toEqual([]);
  });
});
