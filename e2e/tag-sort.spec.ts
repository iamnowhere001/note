import { expect, test } from '@playwright/test';
import { DOC_ICONS } from '@note/core';
import { COPY } from '../apps/web/src/design/copy.ts';
import { sendNote, trackErrors, waitReady } from './helpers.ts';

test('标签排序弹窗：沿用标签树计数与层级，展开子级、上下移动并保存生效', async ({ page }) => {
  const errors = trackErrors(page);
  await waitReady(page);
  await sendNote(page, '因果推断的笔记 #清晰思考/认知 ');
  await sendNote(page, '再补一条认知 #清晰思考/认知 ');
  await sendNote(page, '赔率与概率 #清晰思考/概率 ');
  await sendNote(page, '先做最小的一步 #破局 ');

  const side = page.locator('.sidebar');
  await side.getByRole('button', { name: '标签排序' }).click();
  const dialog = page.getByRole('dialog', { name: '标签排序' });
  await expect(dialog).toBeVisible();

  // 计数与标签树同口径：父标签显示含子级的去重笔记数，叶子显示 #、父标签用展开箭头代替 #
  const parentRow = dialog.locator('.sort-item', { hasText: '清晰思考' });
  await expect(parentRow.locator('.tag-count')).toHaveText('3');
  await expect(parentRow.locator('.tag-hash')).toHaveCount(0);
  const leafRow = dialog.locator('.sort-item', { hasText: '破局' });
  await expect(leafRow.locator('.tag-count')).toHaveText('1');
  await expect(leafRow.locator('.tag-hash')).toHaveText('#');

  // 默认折叠子级；展开后沿用标签树的缩进与引导线，默认顺序按笔记数：认知(2) 在 概率(1) 前
  await expect(dialog.locator('.tag-children')).toHaveCount(0);
  await dialog.getByRole('button', { name: '展开 清晰思考' }).click();
  await expect(dialog.locator('.tag-children')).toHaveCount(1);
  const childRows = dialog.locator('.tag-children .sort-item');
  await expect(childRows).toHaveCount(2);
  await expect(childRows.first()).toContainText('认知');
  await expect(dialog.getByRole('button', { name: '收起全部' })).toBeVisible();

  // 上移子标签：顺序互换并播报，收起/展开全部保留当前调整
  await dialog.getByRole('button', { name: '上移：清晰思考/概率' }).click();
  await expect(childRows.first()).toContainText('概率');
  await expect(dialog.locator('[aria-live="polite"]')).toHaveText('已将 清晰思考/概率 移到第 1 位');
  await dialog.getByRole('button', { name: '收起全部' }).click();
  await expect(dialog.locator('.tag-children')).toHaveCount(0);
  await dialog.getByRole('button', { name: '展开全部' }).click();
  await expect(dialog.locator('.tag-children .sort-item').first()).toContainText('概率');

  // 保存后侧栏标签树按新顺序显示
  await dialog.getByRole('button', { name: '保存' }).click();
  await expect(dialog).toHaveCount(0);
  const sideKids = side.locator('.tag-children .tag-row');
  if ((await sideKids.count()) === 0) {
    await side.locator('.tag-row', { hasText: '清晰思考' }).getByRole('button').first().click();
  }
  await expect(sideKids.first()).toContainText('概率');

  // 再次打开：恢复默认可用，恢复后保存回到按笔记数排序
  await side.getByRole('button', { name: '标签排序' }).click();
  const reopen = page.getByRole('dialog', { name: '标签排序' });
  await expect(reopen.getByRole('button', { name: '恢复默认' })).toBeEnabled();
  await reopen.getByRole('button', { name: '恢复默认' }).click();
  await expect(reopen.getByRole('button', { name: '恢复默认' })).toBeDisabled();
  await reopen.locator('.sort-item', { hasText: '清晰思考' }).locator('.sort-caret').click();
  await expect(reopen.locator('.tag-children .sort-item').first()).toContainText('认知');
  await reopen.getByRole('button', { name: '保存' }).click();
  await expect(reopen).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('标签图标选择器与知识库/文档共用 48 个预设，并保留自定义输入', async ({ page }) => {
  const errors = trackErrors(page);
  await waitReady(page);
  await sendNote(page, '得到一条新认知 #得到 ');
  await page.locator('.tag-row', { hasText: '得到' }).first().click();
  await page.getByRole('button', { name: `${COPY.tagPageMenu}：得到` }).click();
  await page.getByRole('menuitem', { name: COPY.tagPageEdit }).click();
  const dialog = page.getByRole('dialog', { name: COPY.tagEditTitle });
  await expect(dialog.locator('.icon-option')).toHaveCount(DOC_ICONS.length + 1);
  await dialog.getByRole('button', { name: '📈', exact: true }).click();
  await dialog.getByRole('button', { name: COPY.tagEditConfirm }).click();
  await expect(page.locator('.tag-row', { hasText: '得到' }).locator('.tag-glyph')).toHaveText('📈');

  // 自定义输入仍可用
  await page.getByRole('button', { name: `${COPY.tagPageMenu}：得到` }).click();
  await page.getByRole('menuitem', { name: COPY.tagPageEdit }).click();
  await page.getByRole('dialog', { name: COPY.tagEditTitle }).getByLabel(COPY.tagIconCustomLabel).fill('★');
  await page.getByRole('dialog', { name: COPY.tagEditTitle }).getByRole('button', { name: COPY.tagEditConfirm }).click();
  await expect(page.locator('.tag-row', { hasText: '得到' }).locator('.tag-glyph')).toHaveText('★');
  expect(errors).toEqual([]);
});