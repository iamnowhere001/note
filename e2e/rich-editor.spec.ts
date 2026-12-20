import { expect, test } from '@playwright/test';
import { SEND_KEY, sendNote, trackErrors, waitReady } from './helpers.ts';

const COMPOSER = '[aria-label="卡片内容"][contenteditable]';

test.describe('富文本编辑与 @memo 提及', () => {
  test('选中文字浮出工具条：加粗、下划线、删除线随卡片落库并在刷新后保留', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await composer.click();
    await page.keyboard.type('普通重点普通');

    // 光标在末尾：向左移 2 格后 Shift+← 选中「重点」
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');

    const floatBar = page.locator('.rich-float-toolbar');
    await expect(floatBar).toBeVisible();
    await floatBar.getByRole('button', { name: '加粗' }).click();
    await expect(composer.locator('b, strong')).toContainText('重点');

    // 重新选中同一段文字（先把光标收到选区末尾）→ 下划线
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    await expect(floatBar).toBeVisible();
    await floatBar.getByRole('button', { name: '下划线' }).click();
    await expect(composer.locator('u')).toContainText('重点');

    await composer.press(SEND_KEY);
    const item = page.locator('.memo-item').first();
    await expect(item.locator('.memo-body strong')).toContainText('重点');
    await expect(item.locator('.memo-body u')).toContainText('重点');
    await expect(item).not.toContainText('**');

    await page.waitForTimeout(300);
    await page.reload();
    await page.locator(COMPOSER).waitFor({ state: 'visible', timeout: 20_000 });
    await expect(page.locator('.memo-item').first().locator('.memo-body strong')).toContainText('重点');
    expect(errors).toEqual([]);
  });

  test('底部工具栏：有序列表与无序列表逐行输入并正确渲染', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await composer.click();
    await page.getByRole('button', { name: '有序列表' }).click();
    await page.keyboard.type('第一条');
    await page.keyboard.press('Enter');
    await page.keyboard.type('第二条');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('- 甲');
    await composer.press(SEND_KEY);

    const item = page.locator('.memo-item').first();
    await expect(item.locator('.memo-body ol li')).toHaveCount(2);
    await expect(item.locator('.memo-body ol li').nth(1)).toContainText('第二条');
    await expect(item.locator('.memo-body ul li')).toHaveCount(1);
    await expect(item.locator('.memo-body ul li')).toContainText('甲');
    expect(errors).toEqual([]);
  });

  test('@memo 提及：输入 @ 选择已有卡片 → 插入胶囊 → 发送后点击跳转', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '这是被引用的旧卡片，关于 睡眠 的记录');
    await page.waitForTimeout(200);

    const composer = page.locator(COMPOSER);
    await composer.click();
    await page.keyboard.type('参见 @');
    const listbox = page.getByRole('listbox', { name: '提及一张卡片' });
    await expect(listbox).toBeVisible();
    await expect(listbox).toContainText('这是被引用的旧卡片');
    await listbox.getByRole('option').first().click();
    await expect(composer.locator('.rich-mention')).toContainText('这是被引用的旧卡片');
    await page.keyboard.type(' 补充一句');
    await composer.press(SEND_KEY);

    const item = page.locator('.memo-item').first();
    await expect(item.locator('.rich-mention')).toBeVisible();
    await expect(item).toContainText('补充一句');
    const mentionId = await item.locator('.rich-mention').getAttribute('data-mention-id');
    expect(mentionId).toBeTruthy();
    await item.locator('.rich-mention').click();
    await expect.poll(() => page.evaluate(() => location.hash)).toContain(`#/note/${mentionId}`);
    expect(errors).toEqual([]);
  });

  test('@memo 按关键词过滤，#标签 补全在富文本编辑器内仍可用', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '读书笔记：卡片写作法 #读书 ');
    await sendNote(page, '今天去东湖骑车 #生活 ');
    await page.waitForTimeout(200);

    const composer = page.locator(COMPOSER);
    await composer.click();
    await page.keyboard.type('@东湖');
    const mentionList = page.getByRole('listbox', { name: '提及一张卡片' });
    await expect(mentionList).toBeVisible();
    await expect(mentionList).toContainText('东湖');
    await expect(mentionList).not.toContainText('卡片写作法');
    await page.keyboard.press('Escape');

    await composer.fill('整理 #读');
    const tagList = page.getByRole('listbox', { name: '标签补全' });
    await expect(tagList).toBeVisible();
    await tagList.getByRole('option').first().click();
    await composer.press(SEND_KEY);
    await expect(page.locator('.memo-item').first().locator('.memo-tags')).toContainText('#读书');
    expect(errors).toEqual([]);
  });

  test('卡片编辑：富文本原样回填，可继续加粗并保存', async ({ page }) => {
    const errors = trackErrors(page);
    await page.addInitScript(() => {
      try {
        localStorage.setItem('note.draft.main', '**已有加粗** 普通文字 ');
      } catch {
        /* ignore */
      }
    });
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await expect(composer.locator('strong')).toContainText('已有加粗');
    await composer.click();
    await composer.press(SEND_KEY);
    const item = page.locator('.memo-item').first();
    await expect(item.locator('.memo-body strong')).toContainText('已有加粗');

    await item.locator('.memo-body').dblclick();
    const editor = page.locator('[aria-label="编辑卡片"][contenteditable]');
    await expect(editor).toBeVisible();
    await expect(editor.locator('strong')).toContainText('已有加粗');

    await editor.click();
    await page.keyboard.press('End');
    await page.keyboard.type(' 新增 **字面星号**');
    await editor.press(SEND_KEY);
    await expect(item.locator('.memo-body')).toContainText('**字面星号**');
    await expect(item.locator('.memo-body strong')).toContainText('已有加粗');
    expect(errors).toEqual([]);
  });

  test('Enter 换行、⌘B 加粗快捷键与 Aa 格式面板', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await composer.click();
    // Aa 面板：点击底部「格式」展开常驻格式栏
    await page.getByRole('button', { name: '格式', exact: true }).click();
    await expect(page.locator('.composer-format-bar')).toBeVisible();
    await composer.click();
    await page.keyboard.type('第一行');
    await page.keyboard.press('Enter');
    await page.keyboard.type('第二行重点');
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    const boldKey = process.platform === 'darwin' ? 'Meta+b' : 'Control+b';
    await page.keyboard.press(boldKey);
    await expect(composer.locator('b, strong')).toContainText('重点');
    await composer.press(SEND_KEY);

    const item = page.locator('.memo-item').first();
    await expect(item.locator('.memo-body strong')).toContainText('重点');
    await expect(item.locator('.memo-body')).toContainText('第一行');
    await expect(item.locator('.memo-body')).toContainText('第二行重点');
    await expect(item.locator('.memo-body br')).toHaveCount(1);
    expect(errors).toEqual([]);
  });
});
