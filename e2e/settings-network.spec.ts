import { expect, test } from '@playwright/test';
import { trackErrors, waitReady } from './helpers.ts';

test.describe('设置：网络与隐私', () => {
  test('联网开关默认开启并写回本机；隐私边界与代理只读说明可见；网页版显示刷新即最新', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    const dialog = page.getByRole('dialog', { name: '设置' });
    const pane = dialog.locator('#settings-pane');
    await dialog.locator('.settings-rail').getByRole('button', { name: '网络与隐私' }).click();
    await expect(dialog.getByRole('heading', { name: '网络与隐私', level: 1 })).toBeVisible();
    await expect(dialog).toContainText('联网行为、更新检查与隐私边界');

    const images = pane.getByRole('switch', { name: '自动加载网络图片' });
    await expect(images).toHaveAttribute('aria-checked', 'true');
    await images.click();
    await expect(images).toHaveAttribute('aria-checked', 'false');
    expect(await page.evaluate(() => localStorage.getItem('note.network.autoImages'))).toBe('off');
    await images.click();
    await expect(images).toHaveAttribute('aria-checked', 'true');
    expect(await page.evaluate(() => localStorage.getItem('note.network.autoImages'))).toBe('on');

    // 隐私边界：只读说明而非假开关；网页桌面端「自动检查更新」显示刷新即最新
    await expect(pane).toContainText('不收集');
    await expect(pane).toContainText('不发送');
    await expect(pane).toContainText('本机 + 你的服务器');
    await expect(pane).toContainText('跟随系统');
    await expect(pane.getByRole('switch', { name: '自动检查更新' })).toHaveCount(0);
    await expect(pane).toContainText('刷新即最新');
    expect(errors).toEqual([]);
  });

  test('关闭自动加载后，本机没有的网络图片显示占位，点击后才发起加载', async ({ page }) => {
    const errors = trackErrors(page);
    await page.addInitScript(() => {
      localStorage.setItem('note.network.autoImages', 'off');
      // 首次载入前写入一份带附件、但本机没有图片 Blob 的本地快照
      if (!sessionStorage.getItem('net.gate.seeded')) {
        sessionStorage.setItem('net.gate.seeded', '1');
        localStorage.setItem(
          'note.local.v1',
          JSON.stringify({
            v: 1,
            notes: {
              'net-card': {
                id: 'net-card',
                content: '带一张只在服务器上的图片',
                createdAt: 1735000000000,
                clientCreatedAt: 1735000000000,
                updatedAt: 1735000000000,
                pinned: false,
                deletedAt: null,
                conflictOf: null,
                attachmentIds: ['att-remote-1'],
                serverRev: 0,
                dirty: false,
                localEditSeq: 1,
                neverSynced: false,
              },
            },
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
          }),
        );
      }
    });
    const requests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/v1/files/')) requests.push(req.url());
    });
    await waitReady(page);
    const placeholder = page.getByRole('button', { name: '加载网络图片' });
    await expect(placeholder).toBeVisible();
    await expect(placeholder).toContainText('网络图片');
    await expect(placeholder).toContainText('点击加载');
    expect(requests).toEqual([]);

    await placeholder.click();
    await expect.poll(() => requests.length).toBeGreaterThan(0);
    expect(requests[0]).toContain('/api/v1/files/att-remote-1');
    expect(errors).toEqual([]);
  });
});
