import { expect, test } from '@playwright/test';
import { sendNote, trackErrors, waitReady } from './helpers.ts';

test('全部笔记：侧栏分类筛选（无标签 / 有图片 / 有链接）与收起展开', async ({ page }) => {
  const errors = trackErrors(page);
  await waitReady(page);
  await sendNote(page, '普通的记录一条 #健康 ');
  await sendNote(page, '没有标签的随手记');
  await sendNote(page, '看到一篇文章 https://example.com/post 很值得读');

  const nav = page.getByRole('navigation', { name: '主导航' });
  await expect(nav.getByRole('button', { name: '全部笔记' })).toBeVisible();
  const list = page.locator('#nav-category-list');
  await expect(list.getByRole('button', { name: '无标签' })).toBeVisible();
  await expect(list.getByRole('button', { name: '有图片' })).toBeVisible();
  await expect(list.getByRole('button', { name: '有链接' })).toBeVisible();

  await list.getByRole('button', { name: '无标签' }).click();
  await expect(page).toHaveURL(/#\/category\/untagged$/);
  await expect(page.locator('.date-filter')).toContainText('无标签 · 2 条笔记');
  await expect(page.locator('.memo-item')).toHaveCount(2);
  await expect(page.locator('.memo-list')).not.toContainText('#健康');
  await expect(page.getByRole('navigation', { name: '标签路径' })).toContainText('无标签');

  await list.getByRole('button', { name: '有链接' }).click();
  await expect(page.locator('.date-filter')).toContainText('有链接 · 1 条笔记');
  await expect(page.locator('.memo-item')).toHaveCount(1);
  await expect(page.locator('.memo-item')).toContainText('example.com');

  await list.getByRole('button', { name: '有图片' }).click();
  await expect(page.locator('.empty-state')).toContainText('这个分类下还没有笔记。');
  await page.getByRole('button', { name: '回到全部笔记' }).click();
  await expect(page.locator('.memo-item')).toHaveCount(3);

  await nav.getByRole('button', { name: '收起分类' }).click();
  await expect(list).toHaveCount(0);
  await nav.getByRole('button', { name: '展开分类' }).click();
  await expect(list).toBeVisible();
  expect(errors).toEqual([]);
});
