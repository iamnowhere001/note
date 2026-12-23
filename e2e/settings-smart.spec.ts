import { expect, test } from '@playwright/test';
import { trackErrors, waitReady } from './helpers.ts';

test.describe('设置：本地智能独立分类', () => {
  test('通用不再包含本地智能；独立页签的开关即时生效、示例可切换、关闭后不做联想', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    const dialog = page.getByRole('dialog', { name: '设置' });
    const pane = dialog.locator('#settings-pane');

    // 通用页：只剩显示偏好与安装入口，不再出现本地智能
    await expect(dialog.getByRole('heading', { name: '通用', level: 1 })).toBeVisible();
    await expect(pane).not.toContainText('本地智能');
    await expect(pane).not.toContainText('卡片联想');
    await expect(pane.getByRole('switch')).toHaveCount(0);

    // 左栏独立分类：本地智能在通用与快捷键之间
    const rail = dialog.locator('.settings-rail');
    await expect(rail.getByRole('button')).toHaveText(['通用', '本地智能', '快捷键', '网络与隐私', '同步与设备', '每日回顾', '导入导出', '笔记去重', '缓存', '更新日志', '关于']);
    await rail.getByRole('button', { name: '本地智能' }).click();
    await expect(dialog.getByRole('heading', { name: '本地智能', level: 1 })).toBeVisible();
    await expect(dialog.getByRole('heading', { name: '把智能留在本机' })).toBeVisible();
    await expect(dialog.locator('.smart-state')).toHaveText('已开启');

    // 示例走真实本机联想：切换句子即时更新结果
    const demo = dialog.getByRole('group', { name: '试一试' });
    await expect(demo).toContainText('读《卡片笔记写作法》');
    await expect(demo.getByRole('listitem')).toHaveCount(2);
    await demo.getByRole('button', { name: '产品' }).click();
    await expect(demo).toContainText('想法：本地优先意味着点发送就落库');
    await expect(demo.getByRole('listitem')).toHaveCount(1);
    await demo.getByRole('button', { name: '生活' }).click();
    await expect(demo).toContainText('东湖绿道骑了一圈');
    await expect(demo.getByRole('listitem')).toHaveCount(2);

    // 关闭：状态胶囊与示例同步变为关闭态，偏好写入本机
    const sw = pane.getByRole('switch', { name: '卡片联想（想起另一张）' });
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    await expect(dialog.locator('.smart-state')).toHaveText('已关闭');
    await expect(dialog.locator('.smart-demo-list')).toHaveCount(0);
    await expect(demo).toContainText('卡片联想已关闭：卡片底部不再出现「想起另一张」入口，也不会做任何计算。');
    expect(await page.evaluate(() => localStorage.getItem('note.smart.related'))).toBe('off');

    // 再打开：立即恢复联想结果并写回偏好
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    await expect(dialog.locator('.smart-state')).toHaveText('已开启');
    await expect(dialog.locator('.smart-demo-list')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('note.smart.related'))).toBe('on');
    expect(errors).toEqual([]);
  });
});
