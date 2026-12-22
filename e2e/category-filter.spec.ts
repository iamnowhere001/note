import { expect, test } from '@playwright/test';
import { sendNote, trackErrors, waitReady } from './helpers.ts';

test('全部笔记：侧栏分类筛选（无标签 / 有图片 / 有链接）与收起展开', async ({ page }) => {
  const errors = trackErrors(page);
  await waitReady(page);
  await sendNote(page, '普通的记录一条 #健康 ');
  await sendNote(page, '没有标签的随手记');
  await sendNote(page, '看到一篇文章 https://example.com/post 很值得读');

  const nav = page.getByRole('navigation', { name: '主导航' });
  const allNotes = nav.getByRole('button', { name: '全部笔记' });
  await expect(allNotes).toBeVisible();
  const list = page.locator('#nav-category-list');
  await expect(list.getByRole('button', { name: '无标签' })).toBeVisible();
  await expect(list.getByRole('button', { name: '有图片' })).toBeVisible();
  await expect(list.getByRole('button', { name: '有链接' })).toBeVisible();
  // 分类子项右侧展示笔记数（无标签 2、有图片 0、有链接 1）
  await expect(list.getByRole('button', { name: '无标签' })).toContainText('2');
  await expect(list.getByRole('button', { name: '有图片' })).toContainText('0');
  await expect(list.getByRole('button', { name: '有链接' })).toContainText('1');

  await list.getByRole('button', { name: '无标签' }).click();
  await expect(page).toHaveURL(/#\/category\/untagged$/);
  await expect(page.locator('.memo-item')).toHaveCount(2);
  await expect(page.locator('.memo-list')).not.toContainText('#健康');
  await expect(page.getByRole('navigation', { name: '标签路径' })).toContainText('无标签');

  await list.getByRole('button', { name: '有链接' }).click();
  await expect(page.locator('.memo-item')).toHaveCount(1);
  await expect(page.locator('.memo-item')).toContainText('example.com');

  await list.getByRole('button', { name: '有图片' }).click();
  await expect(page.locator('.empty-state')).toContainText('这个分类下还没有笔记。');
  await page.getByRole('button', { name: '回到全部笔记' }).click();
  await expect(page.locator('.memo-item')).toHaveCount(3);

  // 点「全部笔记」整行文字即可收起 / 再点展开，不必只点小箭头
  await expect(allNotes).toHaveAttribute('aria-expanded', 'true');
  await allNotes.click();
  await expect(list).toHaveCount(0);
  await expect(allNotes).toHaveAttribute('aria-expanded', 'false');
  await allNotes.click();
  await expect(list).toBeVisible();
  await expect(allNotes).toHaveAttribute('aria-expanded', 'true');
  expect(errors).toEqual([]);
});

test('侧栏标签树：点父标签整行文字展开 / 收起子标签，叶子仍进入标签页', async ({ page }) => {
  const errors = trackErrors(page);
  await waitReady(page);
  await sendNote(page, '因果推断的笔记 #清晰思考/认知 ');
  await sendNote(page, '赔率与概率 #清晰思考/概率 ');

  const side = page.locator('.sidebar');
  const parentRow = side.locator('.tag-row', { hasText: '清晰思考' });
  const parent = parentRow.locator('.tag-item');
  const children = side.locator('.tag-children');
  await expect(parent).toBeVisible();
  await expect(parent).toHaveAttribute('aria-expanded', 'true');
  await expect(children).toBeVisible();

  // 点父标签整行文字：既展开 / 收起子标签，也选中该标签进入它的标签页
  await parent.click();
  await expect(parent).toHaveAttribute('aria-expanded', 'false');
  await expect(parent).toHaveAttribute('aria-current', 'page');
  await expect(parentRow).toHaveClass(/is-active/);
  await expect(children).toHaveCount(0);
  await expect(page).toHaveURL(/#\/tags\/.+/);

  await parent.click();
  await expect(parent).toHaveAttribute('aria-expanded', 'true');
  await expect(children).toBeVisible();

  const leaf = side.locator('.tag-row', { hasText: '认知' }).getByRole('button');
  await leaf.first().click();
  await expect(leaf.first()).toHaveAttribute('aria-current', 'page');
  await expect(page).toHaveURL(/#\/tags\/.+/);
  expect(errors).toEqual([]);
});
