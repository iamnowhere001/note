import { expect, test } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { sendNote, waitReady } from './helpers.ts';

function openTagPage(tag: string) {
  return `#/tags/${encodeURIComponent(tag)}`;
}

test.describe('菜单子菜单共享行为', () => {
  test('全部笔记排序子菜单：方向键进入、桌面浮在主菜单右侧、Esc 逐层关闭并归还焦点', async ({ page }) => {
    await waitReady(page);
    const trigger = page.getByRole('button', { name: COPY.homePageMenu });
    await trigger.click();
    const main = page.getByRole('menu', { name: COPY.homePageMenu });
    await expect(main).toBeVisible();
    const sortTrigger = main.locator('[data-subtrigger="sort"]');
    await expect(sortTrigger).toBeFocused();

    await page.keyboard.press('ArrowRight');
    const sub = page.getByRole('menu', { name: COPY.tagPageSort });
    await expect(sub).toBeVisible();
    const radios = sub.locator('[role="menuitemradio"]');
    await expect(radios).toHaveCount(4);
    await expect(radios.first()).toBeFocused();

    await page.keyboard.press('ArrowDown');
    await expect(radios.nth(1)).toBeFocused();
    await page.waitForTimeout(300);
    const mainBox = await main.boundingBox();
    const subBox = await sub.boundingBox();
    expect(mainBox).not.toBeNull();
    expect(subBox).not.toBeNull();
    expect(mainBox!.width).toBeGreaterThanOrEqual(235);
    expect(subBox!.x).toBeGreaterThanOrEqual(mainBox!.x + mainBox!.width);
    expect(subBox!.x).toBeLessThanOrEqual(mainBox!.x + mainBox!.width + 10);

    await page.keyboard.press('Escape');
    await expect(sub).toHaveCount(0);
    await expect(main).toBeVisible();
    await expect(sortTrigger).toBeFocused();
    await expect(sortTrigger).toHaveAttribute('aria-expanded', 'false');

    await page.keyboard.press('Escape');
    await expect(main).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test('标签页菜单：方向键进入排序子菜单、返回触发项；悬停删除子菜单后 Esc 逐层退出', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '标签页菜单键盘测试 #书名');
    await page.evaluate((hash) => {
      location.hash = hash;
    }, openTagPage('书名'));

    const trigger = page.getByRole('button', { name: `${COPY.tagPageMenu}：书名` });
    await trigger.click();
    const main = page.getByRole('menu', { name: `${COPY.tagPageMenu}：书名` });
    await expect(main).toBeVisible();
    const sortTrigger = main.locator('[data-subtrigger="sort"]');
    await expect(main.getByRole('menuitem').first()).toBeFocused();

    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(sortTrigger).toBeFocused();
    await page.keyboard.press('ArrowRight');
    const sortMenu = page.getByRole('menu', { name: COPY.tagPageSort });
    await expect(sortMenu).toBeVisible();
    await expect(sortMenu.locator('[role="menuitemradio"]').first()).toBeFocused();
    await page.waitForTimeout(300);
    const mainBox = await main.boundingBox();
    const sortBox = await sortMenu.boundingBox();
    expect(mainBox).not.toBeNull();
    expect(sortBox).not.toBeNull();
    expect(mainBox!.width).toBeGreaterThanOrEqual(235);
    expect(sortBox!.x).toBeGreaterThanOrEqual(mainBox!.x + mainBox!.width);
    expect(sortBox!.x).toBeLessThanOrEqual(mainBox!.x + mainBox!.width + 10);

    await page.keyboard.press('ArrowLeft');
    await expect(sortMenu).toHaveCount(0);
    await expect(sortTrigger).toBeFocused();

    const deleteTrigger = main.locator('[data-subtrigger="delete"]');
    await deleteTrigger.hover();
    const deleteMenu = page.getByRole('menu', { name: COPY.tagDelete });
    await expect(deleteMenu).toBeVisible();
    await expect(deleteMenu.getByRole('menuitem')).toHaveCount(2);
    await expect(main).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(deleteMenu).toHaveCount(0);
    await expect(main).toBeVisible();
    await expect(deleteTrigger).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(main).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test('侧栏标签行尾菜单：End 定位删除触发项、方向键进出子菜单、桌面浮在主菜单右侧', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '侧栏标签菜单测试 #书名');
    const row = page.locator('.tag-row', { hasText: '书名' }).first();
    await row.hover();
    const trigger = page.getByRole('button', { name: `${COPY.tagMore}：书名` });
    await trigger.click();
    const main = page.getByRole('menu', { name: `${COPY.tagMore}：书名` });
    await expect(main).toBeVisible();

    await page.keyboard.press('End');
    const deleteTrigger = main.locator('[data-subtrigger="delete"]');
    await expect(deleteTrigger).toBeFocused();
    await page.keyboard.press('ArrowRight');
    const sub = page.getByRole('menu', { name: COPY.tagDelete });
    await expect(sub).toBeVisible();
    await expect(sub.locator('[role="menuitem"]').first()).toBeFocused();
    await page.waitForTimeout(300);
    const mainBox = await main.boundingBox();
    const subBox = await sub.boundingBox();
    expect(mainBox).not.toBeNull();
    expect(subBox).not.toBeNull();
    expect(subBox!.x).toBeGreaterThanOrEqual(mainBox!.x + mainBox!.width);
    expect(subBox!.x).toBeLessThanOrEqual(mainBox!.x + mainBox!.width + 10);

    await page.keyboard.press('ArrowLeft');
    await expect(sub).toHaveCount(0);
    await expect(deleteTrigger).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(main).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  test('窄屏：标签页与侧栏标签菜单的子菜单内联展开在菜单内，并可点击开关与选择排序项', async ({ page }) => {
    await page.setViewportSize({ width: 500, height: 844 });
    await waitReady(page);
    await sendNote(page, '窄屏菜单测试 #书名');
    await page.evaluate((hash) => {
      location.hash = hash;
    }, openTagPage('书名'));

    // 标签页面包屑菜单
    const tagTrigger = page.getByRole('button', { name: `${COPY.tagPageMenu}：书名` });
    await tagTrigger.click();
    const tagMenu = page.getByRole('menu', { name: `${COPY.tagPageMenu}：书名` });
    await expect(tagMenu).toBeVisible();
    await tagMenu.locator('[data-subtrigger="sort"]').click();
    const tagSort = page.getByRole('menu', { name: COPY.tagPageSort });
    await expect(tagSort).toBeVisible();
    await expect(tagSort).toHaveClass(/tag-menu-sub-inline/);
    await page.waitForTimeout(300);
    const tagMenuBox = await tagMenu.boundingBox();
    const tagSortBox = await tagSort.boundingBox();
    expect(tagMenuBox).not.toBeNull();
    expect(tagSortBox).not.toBeNull();
    expect(tagSortBox!.x).toBeGreaterThanOrEqual(tagMenuBox!.x);
    expect(tagSortBox!.y).toBeGreaterThanOrEqual(tagMenuBox!.y + tagMenuBox!.height);
    expect(tagSortBox!.x + tagSortBox!.width).toBeLessThanOrEqual(tagMenuBox!.x + tagMenuBox!.width + 1);
    await tagSort.getByRole('menuitemradio', { name: COPY.tagSortCreatedAsc }).click();
    await expect(tagMenu).toHaveCount(0);
    await expect(tagSort).toHaveCount(0);

    await tagTrigger.click();
    await expect(tagMenu).toBeVisible();
    await tagMenu.locator('[data-subtrigger="delete"]').click();
    const tagDelete = page.getByRole('menu', { name: COPY.tagDelete });
    await expect(tagDelete).toBeVisible();
    await expect(tagDelete).toHaveClass(/tag-menu-sub-inline/);
    await tagMenu.locator('[data-subtrigger="delete"]').click();
    await expect(tagDelete).toHaveCount(0);
    await tagTrigger.click();
    await expect(tagMenu).toHaveCount(0);

    // 窄屏抽屉里的侧栏标签行尾菜单
    await page.getByRole('button', { name: COPY.navOpen }).click();
    const row = page.locator('.tag-row', { hasText: '书名' }).first();
    await row.hover();
    const rowTrigger = page.getByRole('button', { name: `${COPY.tagMore}：书名` });
    await rowTrigger.click();
    const rowMenu = page.getByRole('menu', { name: `${COPY.tagMore}：书名` });
    await expect(rowMenu).toBeVisible();
    const rowDeleteTrigger = rowMenu.locator('[data-subtrigger="delete"]');
    await rowDeleteTrigger.click();
    const rowDelete = page.getByRole('menu', { name: COPY.tagDelete });
    await expect(rowDelete).toBeVisible();
    await expect(rowDelete).toHaveClass(/tag-menu-sub-inline/);
    await rowDeleteTrigger.click();
    await expect(rowDelete).toHaveCount(0);
  });
});
