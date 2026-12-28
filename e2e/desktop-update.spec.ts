import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, type Page } from '@playwright/test';

/**
 * 桌面端应用内更新的界面回归（用注入的假 Tauri 壳模拟 store.kind === 'desktop'）：
 * 覆盖发现新版本、下载进度/速度/取消/后台与设置页、安装中、就绪重启、失败分类、已是最新、重启后「已更新」确认。
 */

// 与 copy.ts 的 aboutCheckUnknownDesc 保持一致（单独常量，避免在测试里引应用源码）
const COPY_NETWORK_HINT = '可能离线或连不上更新源，稍后再试。';

const CURRENT_VERSION: string = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')).version;

const SAMPLE_NOTES = `### Added
- **更新体验重做**：支持取消下载与速度估算。
- 更新横幅展示本次更新内容。
- 下载失败按原因给出处理建议。

### Fixed
- 重启前保存窗口位置。`;

type CheckPayload =
  | { currentVersion: string; version: string; notes?: string | null; publishedAt?: number | null }
  | null
  | { fail: string };

interface MockOptions {
  check?: CheckPayload;
  downloadError?: { code: string };
  pendingMarker?: { version: string; from: string | null; notes: string | null };
}

async function installDesktopMock(page: Page, options: MockOptions = {}): Promise<void> {
  await page.addInitScript((opts: MockOptions) => {
    const callbacks = new Map<number, (raw: unknown) => void>();
    const listeners = new Map<string, Set<number>>();
    let nextId = 1;
    let restarts = 0;
    let checkCalls = 0;
    let checkResult: unknown = opts.check === undefined ? null : opts.check;
    let pendingDownload: { resolve: (value: unknown) => void; reject: (reason: unknown) => void } | null = null;

    const snapshot = {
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
      if (cmd === 'db_search' || cmd === 'db_history') return Promise.resolve([]);
      if (cmd === 'take_pending_note' || cmd === 'take_capture_prefill' || cmd === 'read_clipboard_text') {
        return Promise.resolve(null);
      }
      if (cmd === 'take_capture_items' || cmd === 'take_capture_texts' || cmd === 'get_capture_tags') {
        return Promise.resolve([]);
      }
      if (cmd === 'plugin:event|listen') {
        const event = String(args?.event ?? '');
        const handler = Number(args?.handler ?? 0);
        const set = listeners.get(event) ?? new Set<number>();
        set.add(handler);
        listeners.set(event, set);
        return Promise.resolve(nextId++);
      }
      if (cmd === 'plugin:event|unlisten') return Promise.resolve();
      if (cmd === 'update_check') {
        checkCalls += 1;
        const result = checkResult;
        if (result && typeof result === 'object' && 'fail' in result) {
          return Promise.reject({ code: (result as { fail: string }).fail, detail: 'mock' });
        }
        return Promise.resolve(result);
      }
      if (cmd === 'update_download') {
        if (opts.downloadError) {
          return Promise.reject({ code: opts.downloadError.code, detail: 'mock' });
        }
        return new Promise((resolve, reject) => {
          pendingDownload = { resolve, reject };
        });
      }
      if (cmd === 'update_cancel') {
        if (pendingDownload) {
          const current = pendingDownload;
          pendingDownload = null;
          current.resolve({ status: 'cancelled' });
          return Promise.resolve(true);
        }
        return Promise.resolve(false);
      }
      if (cmd === 'update_restart') {
        restarts += 1;
        return Promise.resolve();
      }
      return Promise.resolve(null);
    };

    const mock = {
      emit(event: string, payload: unknown) {
        const set = listeners.get(event);
        if (!set) return;
        for (const id of [...set]) callbacks.get(id)?.({ payload });
      },
      resolveDownload(outcome: unknown) {
        const current = pendingDownload;
        pendingDownload = null;
        current?.resolve(outcome);
      },
      rejectDownload(code: string) {
        const current = pendingDownload;
        pendingDownload = null;
        current?.reject({ code, detail: 'mock' });
      },
      setCheck(next: unknown) {
        checkResult = next;
      },
      get restarts() {
        return restarts;
      },
      get checkCalls() {
        return checkCalls;
      },
    };
    (window as unknown as Record<string, unknown>).__updateMock = mock;
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
      invoke,
      transformCallback(callback: (raw: unknown) => void) {
        const id = nextId++;
        callbacks.set(id, callback);
        return id;
      },
    };
    if (opts.pendingMarker) {
      try {
        localStorage.setItem('note.update.pending', JSON.stringify(opts.pendingMarker));
      } catch {
        // 忽略存储不可用
      }
    }
  }, options);
}

async function bootDesktop(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator('[aria-label="笔记内容"][contenteditable]').waitFor({ state: 'visible', timeout: 20_000 });
  await page.waitForFunction(() => document.documentElement.dataset.noteStore === 'desktop', undefined, {
    timeout: 20_000,
  });
}

async function openAbout(page: Page): Promise<void> {
  await page.evaluate(() => {
    location.hash = '#/settings';
  });
  await page.locator('.settings-nav button', { hasText: '关于' }).click();
}

async function shot(page: Page, name: string): Promise<void> {
  const dir = process.env.NOTE_UPDATE_SHOTS;
  if (!dir) return;
  // 等设置面板的淡入动画（260ms）走完，避免截到半透明过渡帧
  await page.waitForTimeout(320);
  await page.screenshot({ path: join(dir, `${name}.png`) });
}

const FOUND = {
  currentVersion: CURRENT_VERSION,
  version: '9.9.0',
  notes: SAMPLE_NOTES,
  publishedAt: 1797800000,
};

function updateButton(page: Page) {
  return page.getByRole('button', { name: /^应用更新：/ });
}

function updateDialog(page: Page) {
  return page.getByRole('dialog', { name: '应用更新' });
}

test('发现新版本：侧栏图标气泡提示，点击弹层查看更新内容；关于页列出更新内容并可展开', async ({ page }) => {
  await installDesktopMock(page, { check: FOUND });
  await bootDesktop(page);
  const button = updateButton(page);
  await expect(button).toBeVisible();
  await expect(button).toHaveAttribute('aria-label', '应用更新：发现新版本 v9.9.0');
  const tip = button.locator('.side-tip');
  await expect(tip).toHaveText('发现新版本 v9.9.0');
  await expect(tip).toHaveCSS('opacity', '0');
  await button.hover();
  await expect(tip).toHaveCSS('opacity', '1');
  await expect(page.locator('[aria-label="应用更新"]')).toHaveCount(0);
  await button.click();
  const dialog = updateDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('发现新版本 v9.9.0');
  await expect(dialog).toContainText('更新内容');
  await expect(dialog.locator('li')).toHaveCount(4);
  await expect(dialog).toContainText('更新体验重做');
  await shot(page, '01-available-popover');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(button).toBeFocused();

  await openAbout(page);
  const pane = page.locator('.settings-pane');
  await expect(pane).toContainText('发现新版本 v9.9.0');
  await expect(pane).toContainText('更新内容');
  await expect(pane.locator('li')).toHaveCount(3);
  await expect(pane).toContainText('更新体验重做');
  await shot(page, '02-about-available');
  await pane.getByRole('button', { name: '展开其余 1 条' }).click();
  await expect(pane.locator('li')).toHaveCount(4);
  await expect(pane).toContainText('重启前保存窗口位置。');
  await pane.getByRole('button', { name: '收起', exact: true }).click();
  await expect(pane.locator('li')).toHaveCount(3);
});

test('下载全流程：侧栏图标进度 → 收起弹层后台继续 → 取消 → 重试 → 安装中 → 就绪 → 点击重启', async ({ page }) => {
  await installDesktopMock(page, { check: FOUND });
  await bootDesktop(page);
  const button = updateButton(page);
  await expect(button).toContainText('发现新版本 v9.9.0');
  await button.click();
  const dialog = updateDialog(page);
  await expect(dialog).toContainText('发现新版本 v9.9.0');

  await dialog.getByRole('button', { name: '下载更新' }).click();
  await expect(dialog).toContainText('正在下载新版本 v9.9.0');
  await expect(button).toContainText('下载中…');
  await expect(dialog.getByRole('button', { name: '取消下载' })).toBeVisible();
  const progress = dialog.getByRole('progressbar');
  await page.evaluate(() => {
    const host = window as unknown as { __updateMock: { emit: (event: string, payload: unknown) => void } };
    host.__updateMock.emit('note://update-progress', {
      downloaded: 5 * 1024 * 1024,
      total: 20 * 1024 * 1024,
      stage: 'downloading',
    });
  });
  await expect(progress).toHaveAttribute('aria-valuenow', '25');
  await expect(button).toContainText('下载中 25%');
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    const host = window as unknown as { __updateMock: { emit: (event: string, payload: unknown) => void } };
    host.__updateMock.emit('note://update-progress', {
      downloaded: 10 * 1024 * 1024,
      total: 20 * 1024 * 1024,
      stage: 'downloading',
    });
  });
  await expect(progress).toHaveAttribute('aria-valuenow', '50');
  await expect(button).toContainText('下载中 50%');
  await expect(dialog).toContainText('50% · 10.0 MB / 20.0 MB');
  await expect(dialog).toContainText('MB/s');
  await expect(dialog).toContainText('还剩');
  await expect(dialog).toContainText('关闭面板后会在后台继续下载');
  await shot(page, '03-downloading-popover');

  // 收起弹层不打断下载：顶栏按钮保留进度，再点开可继续操作
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(button).toContainText('下载中 50%');
  await button.click();
  await expect(dialog).toContainText('正在下载新版本 v9.9.0');

  // 取消下载：等待后端中止任务后回到可下载状态
  await dialog.getByRole('button', { name: '取消下载' }).click();
  await expect(dialog).toContainText('发现新版本 v9.9.0');
  await expect(button).toContainText('发现新版本 v9.9.0');
  await expect(dialog.getByRole('button', { name: '下载更新' })).toBeVisible();
  await expect(dialog.getByRole('progressbar')).toHaveCount(0);

  // 重试后收起弹层，安装阶段在设置页继续展示，且不给取消按钮
  await dialog.getByRole('button', { name: '下载更新' }).click();
  await expect(button).toContainText('下载中…');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await openAbout(page);
  const pane = page.locator('.settings-pane');
  await expect(pane).toContainText('正在下载更新 v9.9.0…');
  await page.evaluate(() => {
    const host = window as unknown as { __updateMock: { emit: (event: string, payload: unknown) => void } };
    host.__updateMock.emit('note://update-progress', {
      downloaded: 20 * 1024 * 1024,
      total: 20 * 1024 * 1024,
      stage: 'installing',
    });
  });
  await expect(pane).toContainText('正在安装更新 v9.9.0…');
  await expect(pane).toContainText('管理员密码');
  await expect(button).toContainText('正在安装…');
  await shot(page, '04-about-installing');
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const host = window as unknown as { __updateMock: { resolveDownload: (outcome: unknown) => void } };
    host.__updateMock.resolveDownload({ status: 'installed', version: '9.9.0' });
  });
  await expect(button).toHaveAttribute('aria-label', '应用更新：重启以升级到 9.9.0');
  await expect(button.locator('.side-tip')).toHaveText('重启以升级到 9.9.0');
  await shot(page, '05-ready-icon');
  const marker = await page.evaluate(() => localStorage.getItem('note.update.pending'));
  expect(marker).not.toBeNull();
  expect(JSON.parse(marker as string)).toMatchObject({ version: '9.9.0', from: CURRENT_VERSION });
  await button.click();
  await expect(dialog).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { __updateMock: { restarts: number } }).__updateMock.restarts),
    )
    .toBe(1);
});

test('下载失败：侧栏图标气泡提示失败，弹层按错误分类给出建议，可重试或稍后', async ({ page }) => {
  await installDesktopMock(page, { check: FOUND, downloadError: { code: 'permission' } });
  await bootDesktop(page);
  const button = updateButton(page);
  await expect(button).toContainText('发现新版本 v9.9.0');
  await button.click();
  const dialog = updateDialog(page);
  await dialog.getByRole('button', { name: '下载更新' }).click();
  await expect(button).toContainText('更新失败');
  await expect(dialog).toContainText('更新没有完成');
  await expect(dialog).toContainText('没有权限替换应用');
  await expect(dialog.getByRole('button', { name: '重试下载' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: '稍后' })).toBeVisible();
  await shot(page, '06-error-popover');
  await dialog.getByRole('button', { name: '稍后' }).click();
  await expect(button).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
});

test('安装过程中失败（如系统授权被取消）也能给出原因并重试', async ({ page }) => {
  await installDesktopMock(page, { check: FOUND });
  await bootDesktop(page);
  const button = updateButton(page);
  await button.click();
  const dialog = updateDialog(page);
  await expect(dialog).toContainText('发现新版本 v9.9.0');
  await dialog.getByRole('button', { name: '下载更新' }).click();
  await page.evaluate(() => {
    const host = window as unknown as {
      __updateMock: { emit: (event: string, payload: unknown) => void; rejectDownload: (code: string) => void };
    };
    host.__updateMock.emit('note://update-progress', { downloaded: 1024, total: 2048, stage: 'installing' });
  });
  await expect(dialog).toContainText('正在安装新版本 v9.9.0');
  await expect(button).toContainText('正在安装…');
  await page.evaluate(() => {
    const host = window as unknown as { __updateMock: { rejectDownload: (code: string) => void } };
    host.__updateMock.rejectDownload('disk');
  });
  await expect(dialog).toContainText('磁盘空间不足');
  await expect(button).toContainText('更新失败');
  await expect(dialog.getByRole('button', { name: '重试下载' })).toBeVisible();
});

test('已是最新版本：侧栏不出现更新图标，关于页显示上次检查时间；检查失败不打扰且可手动重试', async ({ page }) => {
  await installDesktopMock(page, { check: null });
  await bootDesktop(page);
  await expect(updateButton(page)).toHaveCount(0);
  await expect(page.locator('[aria-label="应用更新"]')).toHaveCount(0);
  await openAbout(page);
  const pane = page.locator('.settings-pane');
  await expect(pane).toContainText('已是最新版本');
  await expect(pane).toContainText('上次检查：');
  await shot(page, '07-about-latest');

  // 手动重新检查时更新源失败 → 显示错误提示，不丢「已是最新」的态
  await page.evaluate(() => {
    (window as unknown as { __updateMock: { setCheck: (next: unknown) => void } }).__updateMock.setCheck({
      fail: 'network',
    });
  });
  await pane.getByRole('button', { name: '检查更新' }).click();
  await expect(pane).toContainText('暂时无法检查更新');
  await expect(pane).toContainText(COPY_NETWORK_HINT);

  // 恢复后再次检查发现新版本
  await page.evaluate((found) => {
    (window as unknown as { __updateMock: { setCheck: (next: unknown) => void } }).__updateMock.setCheck(found);
  }, FOUND);
  await pane.getByRole('button', { name: '检查更新' }).click();
  await expect(pane).toContainText('发现新版本 v9.9.0');
  await expect(pane).toContainText('更新内容');
  await expect(updateButton(page)).toContainText('发现新版本 v9.9.0');
});

test('关闭自动检查更新：启动与打开关于页都不请求更新源，仍可手动检查', async ({ page }) => {
  await installDesktopMock(page, { check: FOUND });
  await page.addInitScript(() => {
    try {
      localStorage.setItem('note.network.autoUpdate', 'off');
    } catch {
      // 忽略存储不可用
    }
  });
  await bootDesktop(page);
  // 超过启动延迟（1200ms）后仍不应自动请求更新源
  await page.waitForTimeout(1700);
  const checkCalls = () =>
    page.evaluate(() => (window as unknown as { __updateMock: { checkCalls: number } }).__updateMock.checkCalls);
  expect(await checkCalls()).toBe(0);
  await expect(updateButton(page)).toHaveCount(0);

  await openAbout(page);
  const pane = page.locator('.settings-pane');
  await expect(pane).toContainText('检查更新');
  await expect(pane).toContainText('自动检查更新已关闭，可随时手动检查。');
  expect(await checkCalls()).toBe(0);

  // 手动检查不受开关限制
  await pane.getByRole('button', { name: '检查更新' }).click();
  await expect(pane).toContainText('发现新版本 v9.9.0');
  expect(await checkCalls()).toBe(1);
});

test('关于页下载中：显示进度条与取消按钮，取消后回到可下载状态', async ({ page }) => {
  await installDesktopMock(page, { check: FOUND });
  await bootDesktop(page);
  await updateButton(page).waitFor({ state: 'visible' });
  await openAbout(page);
  const pane = page.locator('.settings-pane');
  await expect(pane).toContainText('发现新版本 v9.9.0');
  await pane.getByRole('button', { name: '下载并更新' }).click();
  await expect(pane).toContainText('正在下载更新 v9.9.0…');
  await page.evaluate(() => {
    const host = window as unknown as { __updateMock: { emit: (event: string, payload: unknown) => void } };
    host.__updateMock.emit('note://update-progress', {
      downloaded: 2 * 1024 * 1024,
      total: 8 * 1024 * 1024,
      stage: 'downloading',
    });
  });
  const progress = pane.getByRole('progressbar');
  await expect(progress).toHaveAttribute('aria-valuenow', '25');
  await expect(pane).toContainText('25% · 2.0 MB / 8.0 MB');
  await shot(page, '08-about-downloading');
  await pane.getByRole('button', { name: '取消下载' }).click();
  await expect(pane).toContainText('发现新版本 v9.9.0');
  await expect(pane.getByRole('button', { name: '下载并更新' })).toBeVisible();
  await expect(pane.getByRole('progressbar')).toHaveCount(0);
});

test('重启后的「已更新到 vX」确认：侧栏图标气泡提示，弹层展示更新内容，点知道了关闭', async ({ page }) => {
  await installDesktopMock(page, {
    check: null,
    pendingMarker: { version: CURRENT_VERSION, from: '0.1.0', notes: SAMPLE_NOTES },
  });
  await bootDesktop(page);
  const button = updateButton(page);
  await expect(button).toContainText(`已更新到 v${CURRENT_VERSION}`);
  await button.click();
  const dialog = updateDialog(page);
  await expect(dialog).toContainText(`已更新到 v${CURRENT_VERSION}`);
  await expect(dialog).toContainText(`已从 v0.1.0 更新到 v${CURRENT_VERSION}`);
  await expect(dialog.locator('li')).toHaveCount(4);
  await expect(dialog).toContainText('重启前保存窗口位置。');
  await shot(page, '09-installed-popover');
  await dialog.getByRole('button', { name: '知道了' }).click();
  await expect(button).toHaveCount(0);
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('note.update.pending'))).toBeNull();
});