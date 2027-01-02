import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { NETWORK_COPY } from '../apps/web/src/design/networkCopy.ts';
import { PLATFORM_COPY } from '../apps/web/src/design/platformCopy.ts';
import { trackErrors } from './helpers.ts';

/**
 * Android 系统集成（M185-05）：用假 Tauri 壳模拟 Android 客户端（UA 含 Android + 本地 IPC），
 * 验证分享 intent 预填并自动展开输入面板、静态快捷方式路由、每日回顾本地通知权限 / 调度、
 * 设置页平台文案与关于页「发现新版本」走 open_url。
 */

interface AndroidMockOptions {
  shareText?: string | null;
  route?: string | null;
  notifState?: 'default' | 'granted' | 'denied';
  autoUpdateOff?: boolean;
}

interface Call {
  cmd: string;
  args: Record<string, unknown> | null;
}

async function installAndroidMock(page: Page, options: AndroidMockOptions = {}): Promise<void> {
  await page.addInitScript((opts: AndroidMockOptions) => {
    if (opts.autoUpdateOff) localStorage.setItem('note.network.autoUpdate', 'off');
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      get: () => 'Mozilla/5.0 (Linux; Android 16; 23116PN5BC) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36',
    });
    Object.defineProperty(navigator, 'platform', { configurable: true, get: () => 'Linux armv81' });
    const calls: Array<{ cmd: string; args: unknown }> = [];
    (window as unknown as Record<string, unknown>).__noteCalls = calls;
    let share: string | null = opts.shareText ?? null;
    let route: string | null = opts.route ?? null;
    let notifState: string = opts.notifState ?? 'default';
    const snapshot = {
      v: 1,
      notes: {},
      pending: {},
      setting: null,
      meta: {
        cursor: 0,
        pushLimit: 3,
        pullLimit: 50,
        pushStreak: 0,
        pullStreak: 0,
        lastSyncAt: null,
        lastMaintenanceAt: null,
        lastBackupAt: null,
      },
    };
    const invoke = (cmd: string, args?: Record<string, unknown>) => {
      calls.push({ cmd, args: args ?? null });
      if (cmd === 'db_init') return Promise.resolve(snapshot);
      if (cmd === 'db_exec_batch') {
        const ops = Array.isArray(args?.ops) ? args.ops : [];
        return Promise.resolve(ops.map(() => ({ ok: true, storageFull: false, message: '', cleared: null })));
      }
      if (cmd === 'db_search' || cmd === 'db_history' || cmd === 'db_doc_history') return Promise.resolve([]);
      if (cmd === 'take_share_intent') {
        const text = share;
        share = null;
        return Promise.resolve(text);
      }
      if (cmd === 'take_launch_route') {
        const value = route;
        route = null;
        return Promise.resolve(value);
      }
      if (cmd === 'notification_permission_state') return Promise.resolve(notifState);
      if (cmd === 'request_notification_permission') {
        // 系统授权框异步返回：请求当下仍是原状态，授权结果在下次查询（页面回到前台）时生效
        const before = notifState;
        notifState = 'granted';
        return Promise.resolve(before);
      }
      if (cmd === 'plugin:event|listen') return Promise.resolve(1);
      if (cmd === 'plugin:event|unlisten') return Promise.resolve();
      return Promise.resolve(null);
    };
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
      invoke,
      transformCallback: () => 1,
    };
  }, options);
}

async function waitAndroidReady(page: Page, { dock = true }: { dock?: boolean } = {}): Promise<string[]> {
  const errors = trackErrors(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.waitForFunction(() => document.documentElement.dataset.noteStore !== undefined, undefined, {
    timeout: 20_000,
  });
  // 输入坞只在首页 / 标签页渲染；直达 #/review 等子页时不能等它出现
  if (dock) await page.locator('.mobile-dock').waitFor({ state: 'visible', timeout: 20_000 });
  return errors;
}

async function noteCalls(page: Page): Promise<Call[]> {
  return page.evaluate(() => (window as unknown as { __noteCalls?: Call[] }).__noteCalls ?? []);
}

function composeSheet(page: Page) {
  return page.getByRole('dialog', { name: '写一条' });
}

test.describe('Android 系统集成（C3）', () => {
  test('分享文字到 Note：自动打开输入面板并预填正文', async ({ page }) => {
    await installAndroidMock(page, { shareText: '  分享的一段话 https://example.com  ' });
    const errors = await waitAndroidReady(page);
    const sheet = composeSheet(page);
    await expect(sheet).toBeVisible({ timeout: 10_000 });
    await expect(sheet.locator('[aria-label="笔记内容"][contenteditable]')).toContainText(
      '分享的一段话 https://example.com',
    );
    const calls = await noteCalls(page);
    expect(calls.some((c) => c.cmd === 'take_share_intent')).toBe(true);
    expect(errors).toEqual([]);
  });

  test('快捷方式「写一条」：回到首页并打开输入面板', async ({ page }) => {
    await installAndroidMock(page, { route: 'compose' });
    const errors = await waitAndroidReady(page);
    await expect(composeSheet(page)).toBeVisible({ timeout: 10_000 });
    expect(new URL(page.url()).hash).toBe('');
    expect(errors).toEqual([]);
  });

  test('快捷方式「每日回顾」直达 #/review', async ({ page }) => {
    await installAndroidMock(page, { route: 'review' });
    const errors = await waitAndroidReady(page, { dock: false });
    await expect(page).toHaveURL(/#\/review$/);
    await expect(page.getByRole('heading', { name: '今天的回顾' })).toBeVisible({ timeout: 10_000 });
    expect(errors).toEqual([]);
  });

  test('每日回顾通知：开启提醒即请求通知权限并排每日闹钟，授权后显示已允许，关闭后撤闹钟', async ({ page }) => {
    await installAndroidMock(page, { notifState: 'default' });
    const errors = await waitAndroidReady(page);
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    const dialog = page.getByRole('dialog', { name: '设置' });
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    const pane = dialog.locator('#settings-pane');
    await pane.getByRole('switch', { name: '每日回顾提醒' }).click();
    await expect
      .poll(async () => {
        const calls = await noteCalls(page);
        return calls.some(
          (c) =>
            c.cmd === 'schedule_review_reminder' &&
            c.args?.enabled === true &&
            c.args?.hour === 21 &&
            c.args?.minute === 0 &&
            c.args?.title === '今天的回顾' &&
            c.args?.channelName === '每日回顾',
        );
      })
      .toBe(true);
    await expect
      .poll(async () => (await noteCalls(page)).some((c) => c.cmd === 'request_notification_permission'))
      .toBe(true);
    await expect(pane.getByRole('button', { name: '允许系统通知' })).toBeVisible();

    // 系统授权框关闭回到前台：重新查询权限 → 已允许
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(pane.getByText('到点由系统通知栏提醒，点按直达每日回顾。')).toBeVisible();
    await expect(pane.getByRole('button', { name: '允许系统通知' })).toHaveCount(0);

    // 关闭提醒：同步 enabled=false，原生侧撤闹钟并清通知
    await pane.getByRole('switch', { name: '每日回顾提醒' }).click();
    await expect
      .poll(async () =>
        (await noteCalls(page)).some((c) => c.cmd === 'schedule_review_reminder' && c.args?.enabled === false),
      )
      .toBe(true);
    expect(errors).toEqual([]);
  });

  test('设置 › 快捷键与网络与隐私按手机端展示：无桌面快捷键组与桌面更新说明，开启自动检查触发 Android 检查', async ({
    page,
  }) => {
    let githubHits = 0;
    await page.route('https://api.github.com/repos/iamnowhere001/note/releases/latest', (route) => {
      githubHits += 1;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tag_name: 'v99.0.0',
          html_url: 'https://github.com/iamnowhere001/note/releases/tag/v99.0.0',
          body: null,
          published_at: null,
        }),
      });
    });
    await installAndroidMock(page, { autoUpdateOff: true });
    const errors = await waitAndroidReady(page);

    await page.evaluate(() => {
      location.hash = '#/settings/shortcuts';
    });
    const dialog = page.getByRole('dialog', { name: '设置' });
    const pane = dialog.locator('#settings-pane');
    await expect(pane.getByRole('heading', { name: '快捷键', level: 1 })).toBeVisible({ timeout: 10_000 });
    await expect(pane.getByRole('heading', { name: COPY.scGroupDesktop })).toHaveCount(0);
    await expect(pane.locator('[data-shortcut-row="desktop-capture"]')).toHaveCount(0);
    await expect(pane).not.toContainText('网页版的快捷键只在当前页面生效');

    await dialog.locator('.settings-rail').getByRole('button', { name: '网络与隐私', exact: true }).click();
    await expect(pane).toContainText(NETWORK_COPY.autoUpdateDescAndroid);
    await expect(pane).toContainText(PLATFORM_COPY.proxyDescAndroid);
    await expect(pane).not.toContainText(NETWORK_COPY.autoUpdateDescDesktop);
    await expect(pane).not.toContainText(PLATFORM_COPY.proxyDescDesktop);
    await expect(pane).not.toContainText('网页版沿用浏览器与系统的代理设置');

    // 自动检查原本关闭：重新开启当次就触发 Android 更新检查
    const sw = pane.getByRole('switch', { name: '自动检查更新' });
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    await expect.poll(() => githubHits).toBeGreaterThan(0);
    // 新版本只在关于页提示，主视口顶部不再出现横幅
    await expect(page.locator('.notice-banner', { hasText: '发现新版本' })).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('GitHub 有新 Release：只在设置 › 关于提示「发现新版本」，顶部无横幅，去下载走 open_url', async ({ page }) => {
    const releaseUrl = 'https://github.com/iamnowhere001/note/releases/tag/v99.0.0';
    await page.route('https://api.github.com/repos/iamnowhere001/note/releases/latest', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ tag_name: 'v99.0.0', html_url: releaseUrl, body: null, published_at: null }),
      }),
    );
    await installAndroidMock(page);
    const errors = await waitAndroidReady(page);

    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    const dialog = page.getByRole('dialog', { name: '设置' });
    await dialog.locator('.settings-rail').getByRole('button', { name: '关于', exact: true }).click();
    const pane = dialog.locator('#settings-pane');
    await expect(pane).toContainText('发现新版本 v99.0.0', { timeout: 10_000 });
    // 更新检查已完成（关于页已有结果），主视口顶部仍没有横幅
    await expect(page.locator('.notice-banner', { hasText: '发现新版本' })).toHaveCount(0);
    const before = (await noteCalls(page)).filter((c) => c.cmd === 'open_url').length;
    await pane.getByRole('button', { name: '去下载' }).click();
    await expect
      .poll(
        async () => (await noteCalls(page)).filter((c) => c.cmd === 'open_url' && c.args?.url === releaseUrl).length,
      )
      .toBeGreaterThan(before);

    // 关于页外链在 Android 走 open_url（不依赖 target=_blank）
    await pane.getByRole('link', { name: '打开' }).first().click();
    await expect
      .poll(async () =>
        (await noteCalls(page)).some((c) => c.cmd === 'open_url' && String(c.args?.url ?? '').startsWith('https://')),
      )
      .toBe(true);
    expect(errors).toEqual([]);
  });
});
