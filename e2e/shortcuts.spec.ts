import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { findShortcutRow, platformFromNavigator, shortcutRowText } from '../apps/web/src/domain/shortcuts/catalog.ts';
import { trackErrors, waitReady } from './helpers.ts';

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const PLATFORM = platformFromNavigator(process.platform === 'darwin' ? 'MacIntel' : 'Win32');

async function openShortcutsSettings(page: Page) {
  await page.evaluate(() => {
    location.hash = '#/settings/shortcuts';
  });
  const dialog = page.getByRole('dialog', { name: '设置' });
  const pane = dialog.locator('#settings-pane');
  await expect(pane.getByRole('heading', { name: '快捷键', level: 1 })).toBeVisible();
  return pane;
}

/** 假 Tauri 壳（桌面端）：额外记录 set_capture_shortcut 调用，并可切换为「被占用」失败 */
async function installDesktopMock(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' });
    const state = { calls: [] as string[], fail: false };
    (window as unknown as Record<string, unknown>).__captureMock = state;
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
      if (cmd === 'set_capture_shortcut') {
        state.calls.push(String(args?.accelerator ?? ''));
        return state.fail ? Promise.reject(new Error('conflict')) : Promise.resolve(null);
      }
      if (cmd === 'db_search' || cmd === 'db_history') return Promise.resolve([]);
      if (cmd === 'take_pending_note' || cmd === 'take_capture_prefill' || cmd === 'read_clipboard_text') {
        return Promise.resolve(null);
      }
      if (cmd === 'take_capture_items' || cmd === 'take_capture_texts' || cmd === 'get_capture_tags') {
        return Promise.resolve([]);
      }
      if (cmd === 'plugin:event|listen') return Promise.resolve(1);
      if (cmd === 'plugin:event|unlisten') return Promise.resolve();
      if (cmd === 'update_check') return Promise.resolve(null);
      return Promise.resolve(null);
    };
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
      invoke,
      transformCallback() {
        return 1;
      },
    };
  });
}

async function openNewDoc(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: '知识库', exact: true }).click();
  await expect(page).toHaveURL(/#\/docs$/);
  await page.getByRole('button', { name: DOCS_COPY.docsNewKb }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(DOCS_COPY.docsKbNameLabel).fill(title);
  await dialog.getByRole('button', { name: DOCS_COPY.docsCreate }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
  await page.locator('.docs-rail-new').click();
  await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsNewDoc }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
  await expect(page.getByRole('heading', { name: DOCS_COPY.docsUnnamed })).toBeVisible();
}

test.describe('设置 · 快捷键速查（M85-01）', () => {
  test('网页版：场景分组、关键词筛选、场景 chips、空态与清除', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const pane = await openShortcutsSettings(page);

    // 网页版没有桌面端分组，底部保留网页版提示
    await expect(pane.getByRole('heading', { name: COPY.scGroupGlobal })).toBeVisible();
    await expect(pane.getByRole('heading', { name: COPY.scGroupDocsEdit })).toBeVisible();
    await expect(pane.getByRole('heading', { name: COPY.scGroupDesktop })).toHaveCount(0);
    await expect(pane).toContainText('网页版的快捷键只在当前页面生效');

    // 搜索「查找」只留文档查找，状态条给出计数
    const search = pane.getByRole('searchbox', { name: COPY.scFilterLabel });
    await search.fill('查找');
    await expect(pane.locator('[data-shortcut-row="docs-find"]')).toBeVisible();
    await expect(pane.locator('[data-shortcut-row="docs-bold"]')).toHaveCount(0);
    await expect(pane.locator('.sc-status')).toContainText('共 1 项');

    // 清空按钮恢复全部
    await pane.getByRole('button', { name: COPY.scFilterClear }).click();
    await expect(pane.locator('[data-shortcut-row="docs-bold"]')).toBeVisible();

    // 场景筛选：知识库只剩目录 / 文档 / 文档编辑
    await pane.getByRole('button', { name: COPY.scSceneDocs, exact: true }).click();
    await expect(pane.locator('[data-shortcut-row="docs-find"]')).toBeVisible();
    await expect(pane.locator('[data-shortcut-row="global-search"]')).toHaveCount(0);
    await expect(pane.getByRole('button', { name: COPY.scSceneDocs, exact: true })).toHaveAttribute('aria-pressed', 'true');

    // 无结果空态 → 清除筛选回到全部
    await search.fill('zzzz-no-such');
    const empty = pane.locator('.sc-empty');
    await expect(empty).toBeVisible();
    await expect(empty).toContainText(COPY.scFilterEmptyTitle);
    await empty.getByRole('button', { name: COPY.scFilterClear }).click();
    await expect(pane.locator('[data-shortcut-row="global-search"]')).toBeVisible();
    await expect(search).toHaveValue('');
    expect(errors).toEqual([]);
  });

  test('「按一下试试」：捕获组合键、高亮命中行、未命中提示与 Esc 退出', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const pane = await openShortcutsSettings(page);

    const tryButton = pane.getByRole('button', { name: COPY.scTryStart });
    await tryButton.click();
    const status = pane.locator('.sc-status');
    await expect(status).toContainText(COPY.scProbeWait);
    await expect(pane.getByRole('button', { name: COPY.scTryListening })).toHaveAttribute('aria-pressed', 'true');

    // 按下当前平台的查找快捷键 → 高亮「查找」行
    await page.keyboard.press(`${MOD}+f`);
    const findRow = pane.locator('[data-shortcut-row="docs-find"]');
    await expect(findRow).toHaveClass(/is-sc-hit/);
    await expect(status).toContainText('查找');
    await expect(pane.locator('[data-shortcut-row="docs-bold"]')).not.toHaveClass(/is-sc-hit/);

    // 未收录的组合 → 明确未命中，不误报
    await page.keyboard.press(`${MOD}+Alt+Shift+9`);
    await expect(status).toContainText('没有找到');
    await expect(findRow).not.toHaveClass(/is-sc-hit/);

    // Esc 退出捕获模式，状态条消失
    await page.keyboard.press('Escape');
    await expect(pane.locator('.sc-status')).toHaveCount(0);
    await expect(pane.getByRole('button', { name: COPY.scTryStart })).toHaveAttribute('aria-pressed', 'false');
    expect(errors).toEqual([]);
  });

  test('桌面端：出现桌面端分组，快捷记录预设换成键帽单选，失败保留原值并提示', async ({ page }) => {
    const errors = trackErrors(page);
    await installDesktopMock(page);
    await page.goto('/');
    await page.waitForFunction(() => document.documentElement.dataset.noteStore === 'desktop', undefined, { timeout: 20_000 });
    const pane = await openShortcutsSettings(page);

    await expect(pane.getByRole('heading', { name: COPY.scGroupDesktop })).toBeVisible();
    await expect(pane.getByText('网页版的快捷键只在当前页面生效')).toHaveCount(0);

    const row = pane.locator('[data-shortcut-row="desktop-capture"]');
    await expect(row).toBeVisible();
    const radios = row.getByRole('radio');
    await expect(radios).toHaveCount(4);
    await expect(radios.nth(0)).toBeChecked();

    // 切到第二个预设 → 调用壳并记住选择（应用启动时已注册过一次，点击后应新增一次）
    const calls = () => page.evaluate(() => (window as unknown as { __captureMock: { calls: string[] } }).__captureMock.calls);
    const before = (await calls()).length;
    await row.locator('.sc-preset').nth(1).click();
    await expect(radios.nth(1)).toBeChecked();
    await expect.poll(async () => (await calls()).length).toBe(before + 1);
    expect((await calls()).at(-1)).toBe('CommandOrControl+Alt+Space');

    // 切换失败 → 原值保留，行内给出冲突提示
    await page.evaluate(() => {
      (window as unknown as { __captureMock: { fail: boolean } }).__captureMock.fail = true;
    });
    await row.locator('.sc-preset').nth(2).click();
    const alert = row.getByRole('alert');
    await expect(alert).toContainText(COPY.scCaptureConflict);
    await expect(radios.nth(1)).toBeChecked();
    expect(errors).toEqual([]);
  });
});

async function seriousViolations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page }).analyze();
  return result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`);
}

test.describe('快捷键速查 · 无障碍（M85-01）', () => {
  test('默认 / 筛选空态 / 按一下试试捕获态都没有 serious / critical 违规', async ({ page }) => {
    await waitReady(page);
    const pane = await openShortcutsSettings(page);
    await page.waitForTimeout(300);
    expect(await seriousViolations(page)).toEqual([]);

    const search = pane.getByRole('searchbox', { name: COPY.scFilterLabel });
    await search.fill('zzzz-no-such');
    await expect(pane.locator('.sc-empty')).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);

    await pane.locator('.sc-empty').getByRole('button', { name: COPY.scFilterClear }).click();
    await pane.getByRole('button', { name: COPY.scTryStart }).click();
    await expect(pane.locator('.sc-status')).toContainText(COPY.scProbeWait);
    expect(await seriousViolations(page)).toEqual([]);
    await page.keyboard.press('Escape');
  });
});

test.describe('文档快捷键入口（M85-01）', () => {
  test('文档「更多」菜单显示当前平台键帽，快捷键速查跳转设置后可关闭回到原文档；目录树 Backspace 触发删除确认', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await openNewDoc(page, '速查文档');
    const docUrl = page.url();

    // 更多菜单：专注 / 打字机显示当前平台键帽
    await page.getByRole('button', { name: DOCS_COPY.docsMoreMenu }).click();
    const menu = page.getByRole('menu');
    const focusText = shortcutRowText(findShortcutRow('docs-focus')!, PLATFORM);
    const typewriterText = shortcutRowText(findShortcutRow('docs-typewriter')!, PLATFORM);
    await expect(menu.getByRole('menuitemradio', { name: DOCS_COPY.docsFocusMode })).toContainText(focusText);
    await expect(menu.getByRole('menuitemradio', { name: DOCS_COPY.docsTypewriter })).toContainText(typewriterText);

    // 快捷键速查 → 设置对应分区；关闭设置回到原文档
    await menu.getByRole('menuitem', { name: DOCS_COPY.docsShortcuts }).click();
    await expect(page).toHaveURL(/#\/settings\/shortcuts$/);
    const pane = page.getByRole('dialog', { name: '设置' }).locator('#settings-pane');
    await expect(pane.getByRole('heading', { name: '快捷键', level: 1 })).toBeVisible();
    await expect(pane.getByRole('heading', { name: COPY.scGroupDocsEdit })).toBeVisible();
    const settingsDialog = page.getByRole('dialog', { name: '设置' });
    await settingsDialog.getByRole('button', { name: COPY.settingsClose }).click();
    await expect(settingsDialog).toHaveCount(0);
    await expect(page).toHaveURL(docUrl);
    await expect(page.locator('.docs-paper')).toBeVisible();

    // 目录树：macOS 主删除键（Backspace）也能唤起内联确认，Esc 取消不误删
    const tree = page.getByRole('tree', { name: DOCS_COPY.docsTreeLabel });
    const row = tree.locator('[data-doc-row]').first();
    await row.focus();
    await page.keyboard.press('Backspace');
    const confirm = page.locator('.docs-tree-confirm');
    await expect(confirm).toBeVisible();
    await expect(confirm.getByRole('button', { name: DOCS_COPY.docsCancel })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(confirm).toHaveCount(0);
    await expect(tree.locator('[data-doc-row]')).toHaveCount(1);

    // 重命名输入框里的 Backspace 只删字，不误触删除确认
    await page.getByRole('button', { name: DOCS_COPY.docsNodeMenuLabel(DOCS_COPY.docsUnnamed) }).click();
    await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsRename }).click();
    const rename = page.locator('.docs-tree-rename');
    await rename.fill('文档A');
    await rename.press('Backspace');
    await expect(rename).toHaveValue('文档');
    await expect(confirm).toHaveCount(0);
    await rename.press('Escape');
    expect(errors).toEqual([]);
  });
});