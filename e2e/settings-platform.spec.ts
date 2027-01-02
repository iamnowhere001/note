import { expect, test } from '@playwright/test';
import { installMacDesktopMock, waitReady } from './helpers.ts';

const DOWNLOAD_URL = 'https://github.com/iamnowhere001/note/releases/latest';

test.describe('设置：区分网页版与桌面客户端', () => {
  test('网页版：左栏不标注平台，通用不再引导下载客户端，关于仍引导下载 macOS 客户端', async ({ page }) => {
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    const dialog = page.getByRole('dialog', { name: '设置' });
    const pane = dialog.locator('#settings-pane');
    await expect(dialog.locator('.settings-rail-foot')).not.toContainText('网页版');

    // 通用：不再展示桌面客户端下载引导；每日回顾并入通用，以页内分章呈现
    await expect(pane.getByRole('heading', { name: '通用', level: 1 })).toBeVisible();
    await expect(pane.getByRole('heading', { name: '桌面客户端' })).toHaveCount(0);
    await expect(pane).not.toContainText('下载 macOS 客户端');
    await expect(pane.getByRole('link', { name: '前往下载' })).toHaveCount(0);
    await expect(pane.getByRole('heading', { name: '每日回顾' })).toBeVisible();
    await expect(pane.getByRole('switch', { name: '每日回顾提醒' })).toBeVisible();
    await expect(pane.getByRole('switch', { name: '回顾节律' })).toBeVisible();

    // 快捷键：说明网页版与客户端的能力差异
    await dialog.locator('.settings-rail').getByRole('button', { name: '快捷键', exact: true }).click();
    await expect(pane).toContainText('网页版的快捷键只在当前页面生效');
    await expect(pane).toContainText('桌面客户端额外支持系统级快捷记录（macOS 另支持语音便签）');

    // 网络与隐私：代理说明按网页版措辞
    await dialog.locator('.settings-rail').getByRole('button', { name: '网络与隐私', exact: true }).click();
    await expect(pane).toContainText('网页版沿用浏览器与系统的代理设置');

    // 关于：版本号旁不再标注平台，仍提供下载客户端入口
    await dialog.locator('.settings-rail').getByRole('button', { name: '关于', exact: true }).click();
    await expect(pane.locator('.settings-about-version')).not.toContainText('网页版');
    await expect(pane.getByRole('link', { name: '前往下载' })).toHaveAttribute('href', DOWNLOAD_URL);
  });

  test('macOS 客户端：左栏不标注平台，不出现下载客户端引导', async ({ page }) => {
    await installMacDesktopMock(page);
    await page.goto('/');
    await page.waitForFunction(() => document.documentElement.dataset.noteStore === 'desktop', undefined, {
      timeout: 20_000,
    });
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    const dialog = page.getByRole('dialog', { name: '设置' });
    const pane = dialog.locator('#settings-pane');
    await expect(dialog.locator('.settings-rail-foot')).not.toContainText('macOS 客户端');

    await expect(pane.getByRole('heading', { name: '通用', level: 1 })).toBeVisible();
    await expect(pane.getByRole('heading', { name: '桌面客户端' })).toHaveCount(0);
    await expect(pane.getByRole('link', { name: '前往下载' })).toHaveCount(0);
    await expect(pane.getByRole('heading', { name: '安装到主屏' })).toHaveCount(0);
    await expect(pane.getByRole('heading', { name: '每日回顾' })).toBeVisible();

    await dialog.locator('.settings-rail').getByRole('button', { name: '关于', exact: true }).click();
    await expect(pane.locator('.settings-about-version')).not.toContainText('macOS 客户端');
    await expect(pane.getByRole('link', { name: '前往下载' })).toHaveCount(0);
  });
});
