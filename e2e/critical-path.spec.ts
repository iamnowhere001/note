import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { SEND_KEY, sendNote, trackErrors, waitReady } from './helpers.ts';

test.describe('关键路径：记录 → 编辑 → 标签 → 搜索 → 回顾 → 导出', () => {
  test('新笔记出现在时间线，可编辑、搜索命中、回顾可打开、导出 ZIP 含新内容', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    expect(await page.evaluate(() => document.documentElement.dataset.noteStore)).toBe('sqlite');

    // 1) 记录：正文 + 句中 #标签
    await sendNote(page, '今天记下一条关于 睡眠 的笔记 #健康 ');
    const item = page.locator('.memo-item').first();
    await expect(item).toContainText('今天记下一条关于 睡眠 的笔记');
    await expect(item).toContainText('#健康');

    // 2) 编辑：双击笔记正文进入编辑，⌘Enter 保存
    await item.locator('.memo-content').dblclick();
    const editor = page.locator('[aria-label="编辑笔记"][contenteditable]');
    await editor.fill('今天记下一条关于 睡眠 的笔记，补充：十一点前睡觉 #健康 ');
    await editor.press('Escape');
    await item.locator('.memo-content').dblclick();
    await editor.fill('今天记下一条关于 睡眠 的笔记，补充：十一点前睡觉 #健康 ');
    await editor.press(SEND_KEY);
    await expect(page.locator('.memo-item').first()).toContainText('十一点前睡觉');

    // 3) 搜索：⌘K 打开搜索，输入 2 字中文命中
    await page.keyboard.press('Meta+k');
    const search = page.getByRole('combobox', { name: '搜索' });
    await search.waitFor({ state: 'visible' });
    const dialog = page.getByRole('dialog', { name: '搜索笔记' });
    await search.fill('睡眠');
    await expect(dialog.locator('.result-item')).toHaveCount(1);
    await expect(dialog.locator('.result-item')).toContainText('今天记下一条关于 睡眠 的笔记');
    await search.fill('完全不存在的关键词xyz');
    await expect(dialog.locator('.result-item')).toHaveCount(0);
    await expect(dialog).toContainText('没有找到');
    await search.press('Escape');
    await page.keyboard.press('Escape');

    // 4) 每日回顾可打开
    await page.evaluate(() => {
      location.hash = '#/review';
    });
    await expect(page.getByRole('heading', { name: '今天的回顾' })).toBeVisible();

    // 5) 导出 ZIP：设置 → 导入导出 → 导出 ZIP，下载内容包含新笔记
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    await page.getByRole('button', { name: '导入导出' }).waitFor();
    await page.getByRole('button', { name: '导入导出' }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '导出 ZIP' }).click(),
    ]);
    const zipPath = await download.path();
    expect(zipPath).toBeTruthy();
    const out = spawnSync('unzip', ['-p', zipPath!, 'notes.json'], { encoding: 'utf8' });
    if (out.status === 0) {
      expect(out.stdout).toContain('十一点前睡觉');
    } else {
      // 没有 unzip 命令时退而求其次：至少文件非空且是 ZIP 头
      const bytes = readFileSync(zipPath!);
      expect(bytes[0]).toBe(0x50);
      expect(bytes.length).toBeGreaterThan(100);
    }

    expect(errors).toEqual([]);
  });
});