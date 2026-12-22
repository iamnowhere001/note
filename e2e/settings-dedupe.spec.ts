import { expect, test } from '@playwright/test';
import { makeNote, trackErrors, waitReady } from './helpers.ts';

const BASE = new Date(2024, 5, 24, 21, 11, 0).getTime();

function duplicateBackup() {
  return {
    app: 'note',
    version: 1,
    notes: [
      makeNote('dup-1', '重复导入的同一段正文 #学习', BASE),
      { ...makeNote('dup-2', '重复导入的同一段正文 #学习\r\n', BASE), pinned: true },
      makeNote('unique', '只出现一次的卡片', BASE + 60_000),
    ],
    pending: {},
    setting: null,
  };
}

test.describe('设置：笔记去重', () => {
  test('导入重复卡片后展示分组预览，确认清理可撤销，Esc 只取消行内确认', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    const dialog = page.getByRole('dialog', { name: '设置' });
    await dialog.getByRole('button', { name: '导入导出' }).click();

    await dialog.locator('input[type=file][accept*="json"]').setInputFiles({
      name: 'duplicates.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(duplicateBackup())),
    });
    const stage = dialog.getByRole('region', { name: '已选择的备份文件' });
    await stage.getByRole('button', { name: '确认导入' }).click();
    await expect(dialog.getByRole('status').filter({ hasText: '已导入 3 张卡片。' })).toBeVisible();

    await dialog.getByRole('button', { name: '笔记去重' }).click();
    await expect(dialog.getByRole('heading', { name: '笔记去重', level: 1 })).toBeVisible();
    await expect(dialog.getByText('可清理的重复卡片')).toBeVisible();
    const preview = dialog.getByRole('region', { name: '重复分组预览' });
    await expect(preview).toContainText('重复导入的同一段正文');
    await expect(preview).toContainText('×2');
    await expect(preview).toContainText('保留 1 张 · 移入回收站 1 张 · 置顶');

    // 行内二次确认：Esc 只收起确认，不关闭设置弹窗
    await dialog.getByRole('button', { name: '移入回收站（1 张）' }).click();
    await expect(dialog.getByRole('button', { name: '取消' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog.getByRole('button', { name: '确认清理' })).toHaveCount(0);
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: '移入回收站（1 张）' }).click();
    await dialog.getByRole('button', { name: '确认清理' }).click();
    await expect(
      dialog.getByRole('status').filter({ hasText: '已将 1 张重复卡片移入回收站，保留 1 组各 1 张。' }),
    ).toBeVisible();
    await expect(dialog.getByText('没有发现重复卡片')).toBeVisible();
    await expect(dialog.getByRole('button', { name: '移入回收站（0 张）' })).toBeDisabled();

    await dialog.getByRole('button', { name: '撤销' }).click();
    await expect(dialog.getByRole('status').filter({ hasText: '已恢复 1 张卡片。' })).toBeVisible();
    await expect(dialog.getByText('可清理的重复卡片')).toBeVisible();
    await expect(dialog.getByRole('button', { name: '移入回收站（1 张）' })).toBeEnabled();
    expect(errors).toEqual([]);
  });
});
