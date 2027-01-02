import { expect, test, type Page, type Route } from '@playwright/test';
import { trackErrors } from './helpers.ts';

/**
 * 移动端同步（M196-01 / M197-01）：用假 Tauri 壳模拟 Android 客户端（UA 含 Android + 本地 IPC + 桌面本地库），
 * 覆盖未连接首屏的连接链接主路径、剪贴板粘贴配对、顶栏状态入口、下拉同步指示与官方体验站提示。
 */
const ORIGIN = 'http://127.0.0.1:5392';
const OFFICIAL = 'https://note.quiet-b42a0e04.workers.dev';
const PAIR_LINK = `${ORIGIN}/pair#note_pair_test`;

const HEALTH = {
  name: 'note',
  protocol: 3,
  minProtocol: 3,
  needsSetup: false,
  version: '0.1.5',
  runtime: 'worker+d1',
  region: 'LAX',
};

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};

interface AndroidMockOptions {
  syncEnabled?: boolean;
  serverBase?: string;
  token?: string;
  clipboard?: string;
}

async function installAndroidMock(page: Page, options: AndroidMockOptions = {}): Promise<void> {
  await page.addInitScript((opts: AndroidMockOptions) => {
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      get: () => 'Mozilla/5.0 (Linux; Android 16; 23116PN5BC) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36',
    });
    Object.defineProperty(navigator, 'platform', { configurable: true, get: () => 'Linux armv81' });
    if (opts.syncEnabled) localStorage.setItem('note.syncEnabled', '1');
    if (opts.serverBase) localStorage.setItem('note.serverBase', opts.serverBase);
    if (opts.serverBase && opts.token) localStorage.setItem(`note.desktopToken.${opts.serverBase}`, opts.token);
    if (opts.clipboard !== undefined) {
      const text = opts.clipboard;
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { readText: async () => text, writeText: async () => undefined },
      });
    }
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
      if (cmd === 'db_init') return Promise.resolve(snapshot);
      if (cmd === 'db_exec_batch') {
        const ops = Array.isArray(args?.ops) ? args.ops : [];
        return Promise.resolve(ops.map(() => ({ ok: true, storageFull: false, message: '', cleared: null })));
      }
      if (cmd === 'db_search' || cmd === 'db_history' || cmd === 'db_doc_history') return Promise.resolve([]);
      if (cmd === 'take_share_intent' || cmd === 'take_launch_route') return Promise.resolve(null);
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

interface ApiState {
  email: string | null;
  syncCalls: number;
  claims: number;
  healthCalls: number;
  syncDelayMs: number;
}

async function mockApi(page: Page, init: Partial<ApiState> = {}): Promise<ApiState> {
  const state: ApiState = { email: null, syncCalls: 0, claims: 0, healthCalls: 0, syncDelayMs: 0, ...init };
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', headers: CORS, body: JSON.stringify(body) });
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS, body: '' });
    if (path === '/api/v1/health') {
      state.healthCalls += 1;
      return json(route, HEALTH);
    }
    if (path === '/api/v1/me') {
      return state.email
        ? json(route, {
            email: state.email,
            device: { id: 'dev-1', name: 'Android 手机', platform: 'android' },
            limits: { push: 50, pull: 50 },
          })
        : json(route, { message: '未登录' }, 401);
    }
    if (path === '/api/v1/pair/claim') {
      state.claims += 1;
      state.email = 'owner@example.com';
      return json(route, { token: 'sync-token', email: state.email });
    }
    if (path === '/api/v1/sync/snapshot') {
      state.syncCalls += 1;
      if (state.syncDelayMs) await new Promise((r) => setTimeout(r, state.syncDelayMs));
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
      state.syncCalls += 1;
      if (state.syncDelayMs) await new Promise((r) => setTimeout(r, state.syncDelayMs));
      return json(route, {
        results: [],
        changes: [],
        nextCursor: 0,
        hasMore: false,
        minCursor: 0,
        limits: { push: 50, pull: 50 },
      });
    }
    if (path === '/api/v1/auth/logout') {
      state.email = null;
      return json(route, { ok: true });
    }
    if (path === '/api/v1/devices') return json(route, { devices: [] });
    if (path === '/api/v1/backups') return json(route, { backups: [] });
    if (path === '/api/v1/usage') {
      return json(route, {
        notes: 0,
        deletedNotes: 0,
        attachments: 0,
        attachmentBytes: 0,
        approxDbBytes: 1024,
        limitBytes: 5 * 1024 ** 3,
        freeTierNote: '按 Cloudflare D1 免费层约 5 GB 估算',
      });
    }
    return json(route, { ok: true });
  });
  return state;
}

async function openAndroid(page: Page): Promise<string[]> {
  const errors = trackErrors(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('.mobile-dock').waitFor({ state: 'visible', timeout: 20_000 });
  return errors;
}

async function openSyncSettings(page: Page) {
  await page.evaluate(() => {
    location.hash = '#/settings/sync';
  });
  const dialog = page.getByRole('dialog', { name: '设置' });
  await expect(dialog).toBeVisible({ timeout: 10_000 });
  await expect(dialog.getByRole('heading', { name: '同步', level: 1 })).toBeVisible();
  return dialog;
}

/** 在笔记流顶部派发单指触摸事件（usePullSync 监听 document 级 touch 事件） */
async function touch(page: Page, type: 'start' | 'move' | 'end', x: number, y: number): Promise<void> {
  await page.evaluate(
    ({ t, cx, cy }) => {
      const el = document.querySelector('.feed-scroll');
      if (!el) throw new Error('missing .feed-scroll');
      const point = new Touch({ identifier: 1, target: el, clientX: cx, clientY: cy, pageX: cx, pageY: cy });
      const active = t === 'end' ? [] : [point];
      el.dispatchEvent(
        new TouchEvent(`touch${t}`, {
          bubbles: true,
          cancelable: true,
          touches: active,
          targetTouches: active,
          changedTouches: [point],
        }),
      );
    },
    { t: type, cx: x, cy: y },
  );
}

test.describe('移动端同步连接（M197-01）', () => {
  test.use({ hasTouch: true });

  test('Android 未连接：首屏主路径为粘贴连接链接，从剪贴板粘贴即配对登录', async ({ page }) => {
    await installAndroidMock(page, { syncEnabled: true, clipboard: PAIR_LINK });
    const api = await mockApi(page);
    const errors = await openAndroid(page);
    const dialog = await openSyncSettings(page);

    // 主路径：连接另一台设备 → 粘贴连接链接（地址与邮箱登录折叠在下方，无桌面部署面板）
    await expect(dialog.getByText('粘贴连接链接')).toBeVisible();
    await expect(dialog.getByLabel('同步服务地址')).toBeHidden();
    await expect(dialog.getByText(/部署到 Cloudflare|一键部署/)).toHaveCount(0);
    const paste = dialog.getByRole('button', { name: '从剪贴板粘贴' });
    await expect(paste).toBeVisible();
    const pasteBox = await paste.boundingBox();
    expect(Math.round(pasteBox?.height ?? 0)).toBeGreaterThanOrEqual(44);

    await paste.click();
    await expect.poll(() => api.claims, { timeout: 10_000 }).toBe(1);
    // 配对成功后进入已连接视图（账号卡显示邮箱）
    await expect(dialog.getByText('owner@example.com')).toBeVisible({ timeout: 10_000 });
    expect(errors).toEqual([]);
  });

  test('Android 未连接：地址框粘贴整条连接链接点「连接」直接配对，不当作服务器地址探测', async ({ page }) => {
    await installAndroidMock(page, { syncEnabled: true });
    const api = await mockApi(page);
    const errors = await openAndroid(page);
    const dialog = await openSyncSettings(page);

    await dialog.locator('summary', { hasText: '改用服务器地址与邮箱登录' }).click();
    await dialog.getByLabel('同步服务地址').fill(PAIR_LINK);
    await dialog.locator('.settings-inline-form').getByRole('button', { name: '连接', exact: true }).click();
    await expect.poll(() => api.claims, { timeout: 10_000 }).toBe(1);
    expect(await page.evaluate(() => localStorage.getItem('note.serverBase'))).toBe(ORIGIN);
    await expect(dialog.getByText('owner@example.com')).toBeVisible({ timeout: 10_000 });
    expect(errors).toEqual([]);
  });

  test('Android 已连接：顶栏同步状态为 ≥44px 按钮，点击直达设置 › 同步', async ({ page }) => {
    await installAndroidMock(page, { syncEnabled: true, serverBase: ORIGIN, token: 'tok' });
    await mockApi(page, { email: 'owner@example.com' });
    const errors = await openAndroid(page);
    const status = page.locator('.topbar button[aria-label*="点击进入同步设置"]');
    await expect(status).toBeVisible({ timeout: 10_000 });
    const box = await status.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    await status.click();
    await expect(page).toHaveURL(/#\/settings\/sync$/);
    const dialog = page.getByRole('dialog', { name: '设置' });
    await expect(dialog.getByRole('heading', { name: '同步', level: 1 })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('Android 笔记流顶部下拉：未达阈值松开不触发，超过阈值松开触发一次并显示同步中', async ({ page }) => {
    await installAndroidMock(page, { syncEnabled: true, serverBase: ORIGIN, token: 'tok' });
    const api = await mockApi(page, { email: 'owner@example.com' });
    const errors = await openAndroid(page);
    await expect.poll(() => api.syncCalls, { timeout: 10_000 }).toBeGreaterThan(0);
    const baseline = api.syncCalls;
    const indicator = page.locator('.mobile-pull-sync');

    // 未达阈值（40px）：指示条显示「下拉同步」，松开不触发同步、指示条收起
    await touch(page, 'start', 120, 100);
    await touch(page, 'move', 120, 140);
    await expect(indicator).toContainText('下拉同步');
    await touch(page, 'end', 120, 140);
    await expect(indicator).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(api.syncCalls).toBe(baseline);

    // 超过阈值（80px）：指示条变「松开同步」，松开触发同步并显示「同步中…」
    api.syncDelayMs = 400;
    await touch(page, 'start', 120, 100);
    await touch(page, 'move', 120, 180);
    await expect(indicator).toContainText('松开同步');
    await touch(page, 'end', 120, 180);
    await expect(indicator).toContainText('同步中…');
    await expect.poll(() => api.syncCalls, { timeout: 5_000 }).toBe(baseline + 1);
    await expect(indicator).toHaveCount(0, { timeout: 5_000 });
    expect(errors).toEqual([]);
  });

  test('官方体验站地址：未登录时提示这是公开体验站', async ({ page }) => {
    await installAndroidMock(page, { syncEnabled: true, serverBase: OFFICIAL });
    await mockApi(page);
    const errors = await openAndroid(page);
    const dialog = await openSyncSettings(page);
    await expect(
      dialog.getByText('这是公开体验站，仅适合体验；要在自己的设备间同步，请部署自己的同步服务或填写你的服务地址。'),
    ).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('普通地址未登录：不显示公开体验站提示', async ({ page }) => {
    await installAndroidMock(page, { syncEnabled: true, serverBase: ORIGIN });
    await mockApi(page);
    const errors = await openAndroid(page);
    const dialog = await openSyncSettings(page);
    await expect(dialog.getByText('这是公开体验站')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe('Web 退出登录提示（M197-01）', () => {
  test('退出登录后 Toast 说明云端数据仍在、重新登录即回', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('note.syncEnabled', '1'));
    const api = await mockApi(page, { email: 'owner@example.com' });
    await page.setViewportSize({ width: 1280, height: 800 });
    const errors = trackErrors(page);
    await page.goto('/');
    await page.waitForFunction(() => document.documentElement.dataset.noteStore === 'sqlite', undefined, {
      timeout: 20_000,
    });
    await page.evaluate(() => {
      location.hash = '#/settings/sync';
    });
    const dialog = page.getByRole('dialog', { name: '设置' });
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(dialog.getByText('owner@example.com')).toBeVisible();
    await dialog.getByRole('button', { name: '退出登录' }).click();
    await expect(page.locator('.toast')).toContainText('已退出登录。云端数据仍在，重新登录后就会回到这台设备。');
    await expect.poll(() => api.email).toBeNull();
    expect(errors).toEqual([]);
  });
});
