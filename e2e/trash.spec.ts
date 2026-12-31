import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { sendNote, waitReady } from './helpers.ts';

/** 新建知识库与一篇文档，返回文档标题 */
async function createKbWithDoc(
  page: import('@playwright/test').Page,
  kbTitle: string,
  docTitle: string,
): Promise<void> {
  await page.getByRole('button', { name: '知识库', exact: true }).click();
  await expect(page).toHaveURL(/#\/docs$/);
  await page.getByRole('button', { name: DOCS_COPY.docsNewKb }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(DOCS_COPY.docsKbNameLabel).fill(kbTitle);
  await dialog.getByRole('button', { name: DOCS_COPY.docsCreate }).click();
  await expect(page.getByRole('heading', { name: kbTitle })).toBeVisible();
  await page.locator('.docs-rail-new').click();
  await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsNewDoc }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
  await page.getByRole('button', { name: DOCS_COPY.docsNodeMenuLabel(DOCS_COPY.docsUnnamed) }).click();
  await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsRename }).click();
  const input = page.locator('.docs-tree-rename');
  await input.fill(docTitle);
  await input.press('Enter');
  await expect(page.locator('.docs-tree-row', { hasText: docTitle })).toBeVisible();
}

test.describe('回收站：删除时间、单卡彻底删除与清空回收站（ADR-0029）', () => {
  test('笔记显示删除于精确时间；菜单二次确认可取消/确认；清空回收站需确认并回到空态', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '第一条留到清空 #收件箱');
    await sendNote(page, '第二条单独彻底删除');

    // 从时间线移入回收站
    for (const text of ['第一条留到清空', '第二条单独彻底删除']) {
      const card = page.locator('.memo-item', { hasText: text });
      await card.locator('.memo-more').click();
      await page.getByRole('menu').getByRole('menuitem', { name: COPY.deleteNote }).click();
    }
    await page.evaluate(() => {
      location.hash = '#/trash';
    });

    const items = page.locator('.trash-view .memo-item');
    await expect(items).toHaveCount(2);
    // 补充「删除时间」：每条笔记显示 删除于 YYYY-MM-DD HH:mm:ss，并带到期倒计时
    const deletedLine = items.first().locator('.trash-deleted-at');
    await expect(deletedLine).toContainText(`${COPY.trashDeletedPrefix} 20`);
    expect((await deletedLine.innerText()).trim()).toMatch(/^删除于 \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    await expect(items.first().locator('.trash-expiry')).toContainText('还有 30 天到期');

    // 单卡「…」菜单：恢复 / 彻底删除
    const victim = page.locator('.trash-view .memo-item', { hasText: '第二条单独彻底删除' });
    await victim.locator('.memo-more').click();
    const menu = page.getByRole('menu', { name: COPY.trashMenuLabel });
    await expect(menu.getByRole('menuitem', { name: COPY.restore })).toBeVisible();
    await menu.getByRole('menuitem', { name: COPY.deleteForever }).click();

    // 内联二次确认：焦点默认在「取消」，Esc 可取消
    const confirmBar = victim.locator('.trash-confirm');
    await expect(confirmBar).toContainText(COPY.confirmDeleteForever);
    await expect(confirmBar.getByRole('button', { name: COPY.cancel })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(confirmBar).toHaveCount(0);
    await expect(victim).toBeVisible();

    // 再次确认彻底删除：本机笔记立即消失，不再有确认条残留
    await victim.locator('.memo-more').click();
    await page
      .getByRole('menu', { name: COPY.trashMenuLabel })
      .getByRole('menuitem', { name: COPY.deleteForever })
      .click();
    await victim.locator('.trash-confirm').getByRole('button', { name: COPY.confirmDeleteYes }).click();
    await expect(items).toHaveCount(1);
    await expect(page.locator('.trash-view .memo-item', { hasText: '第二条单独彻底删除' })).toHaveCount(0);

    // 清空回收站：先确认（说明数量与不可恢复），Esc 取消
    const clearTrigger = page.getByRole('button', { name: COPY.trashClear });
    await clearTrigger.click();
    const clearBar = page.locator('.trash-clear-bar');
    await expect(clearBar).toContainText('确定清空回收站中的 1 条笔记吗？清空后不可恢复。');
    await expect(clearBar.getByRole('button', { name: COPY.trashClearCancel })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(clearBar).toHaveCount(0);
    await expect(items).toHaveCount(1);
    await expect(clearTrigger).toBeFocused();

    // 确认清空：列表清空 → 空态（含说明），清空按钮消失
    await clearTrigger.click();
    await page.locator('.trash-clear-bar').getByRole('button', { name: COPY.trashClearYes }).click();
    await expect(items).toHaveCount(0);
    await expect(page.locator('.trash-empty .empty-state')).toHaveText(COPY.trashEmpty);
    await expect(page.locator('.trash-empty .empty-state-hint')).toHaveText(COPY.trashEmptyHint);
    await expect(page.getByRole('button', { name: COPY.trashClear })).toHaveCount(0);
  });

  test('菜单「恢复」把笔记放回时间线，并从回收站移除', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '误删的笔记 #整理');
    const card = page.locator('.memo-item', { hasText: '误删的笔记' });
    await card.locator('.memo-more').click();
    await page.getByRole('menu').getByRole('menuitem', { name: COPY.deleteNote }).click();
    await page.evaluate(() => {
      location.hash = '#/trash';
    });
    const item = page.locator('.trash-view .memo-item', { hasText: '误删的笔记' });
    await expect(item).toHaveCount(1);
    await item.locator('.memo-more').click();
    await page.getByRole('menu', { name: COPY.trashMenuLabel }).getByRole('menuitem', { name: COPY.restore }).click();
    await expect(item).toHaveCount(0);
    await expect(page.locator('.trash-view .empty-state')).toHaveText(COPY.trashEmpty);

    // 回到时间线仍能看到这条笔记
    await page.evaluate(() => {
      location.hash = '#/';
    });
    await expect(page.locator('.memo-item', { hasText: '误删的笔记' })).toHaveCount(1);
  });

  test('回收站收进设置 › 数据：侧栏不再占入口，清空同时覆盖笔记与知识库文档（M176-01）', async ({ page }) => {
    await waitReady(page);
    // 侧栏不再有回收站入口
    await expect(
      page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: COPY.navTrash, exact: true }),
    ).toHaveCount(0);

    // 准备一条待清理文档与一条待清理笔记
    await createKbWithDoc(page, '库甲', '待清理文档');
    const tree = page.getByRole('tree', { name: DOCS_COPY.docsTreeLabel });
    await tree.locator('[data-doc-row]', { hasText: '待清理文档' }).focus();
    await page.keyboard.press('Delete');
    await page.locator('.docs-tree-confirm').getByRole('button', { name: DOCS_COPY.docsConfirmDelete }).click();
    await page.goto('/#/');
    await sendNote(page, '待清理笔记 #整理');
    const card = page.locator('.memo-item', { hasText: '待清理笔记' });
    await card.locator('.memo-more').click();
    await page.getByRole('menu').getByRole('menuitem', { name: COPY.deleteNote }).click();

    // 设置 › 数据 › 回收站：同一处汇总笔记与文档
    await page.getByRole('button', { name: COPY.navSettings, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '设置' });
    await dialog.getByRole('button', { name: COPY.navTrash, exact: true }).click();
    await expect(dialog.getByRole('heading', { name: COPY.navTrash })).toBeVisible();
    await expect(dialog.locator('.trash-bar-count')).toHaveText('待清理：1 条笔记、1 篇文档');
    const docsRegion = dialog.getByRole('region', { name: DOCS_COPY.trashDocsSection });
    await expect(docsRegion.locator('.trash-docs-row', { hasText: '待清理文档' })).toContainText('库甲');

    // 清空回收站：确认文案列出笔记与文档，一次清空两类
    await dialog.getByRole('button', { name: COPY.trashClear }).click();
    const clearBar = dialog.locator('.trash-clear-bar');
    await expect(clearBar).toContainText('确定清空回收站中的 1 条笔记、1 篇文档吗？清空后不可恢复。');
    await clearBar.getByRole('button', { name: COPY.trashClearYes }).click();
    await expect(dialog.locator('.trash-empty .empty-state')).toHaveText(COPY.trashEmpty);
    await expect(docsRegion).toHaveCount(0);

    // 旧深链 #/trash 仍直达设置 › 数据 › 回收站
    await page.goto('/#/trash');
    const dialog2 = page.getByRole('dialog', { name: '设置' });
    await expect(dialog2.getByRole('button', { name: COPY.navTrash, exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(dialog2.locator('.trash-empty')).toBeVisible();
  });
});

test('回收站菜单、单卡确认条与清空确认条无 serious / critical 无障碍违规', async ({ page }) => {
  await waitReady(page);
  await sendNote(page, '无障碍扫描：待进回收站 #整理');
  const card = page.locator('.memo-item', { hasText: '无障碍扫描' });
  await card.locator('.memo-more').click();
  await page.getByRole('menu').getByRole('menuitem', { name: COPY.deleteNote }).click();
  await page.evaluate(() => {
    location.hash = '#/trash';
  });
  const item = page.locator('.trash-view .memo-item', { hasText: '无障碍扫描' });
  await expect(item).toHaveCount(1);
  await item.locator('.memo-more').click();
  await expect(page.getByRole('menu', { name: COPY.trashMenuLabel })).toBeVisible();
  // 等卡片入场动画（320ms，opacity 0 → 1）结束再扫描：动画中间态会按混合透明度算对比度，误报不足
  await page.waitForTimeout(400);
  const withMenu = await new AxeBuilder({ page }).analyze();
  const menuBad = withMenu.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  if (menuBad.length)
    console.log(
      'TRASH_MENU_VIOLATIONS',
      JSON.stringify(
        menuBad.map((v) => ({
          id: v.id,
          help: v.help,
          nodes: v.nodes.slice(0, 2).map((n) => ({ html: n.html, target: n.target, data: n.any.map((x) => x.data) })),
        })),
      ),
    );
  expect(menuBad.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  await page.keyboard.press('Escape');

  await item.locator('.memo-more').click();
  await page
    .getByRole('menu', { name: COPY.trashMenuLabel })
    .getByRole('menuitem', { name: COPY.deleteForever })
    .click();
  await expect(item.locator('.trash-confirm')).toBeVisible();
  await page.getByRole('button', { name: COPY.trashClear }).click();
  await expect(page.locator('.trash-clear-bar')).toBeVisible();
  const withConfirm = await new AxeBuilder({ page }).analyze();
  const confirmBad = withConfirm.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  if (confirmBad.length)
    console.log('TRASH_CONFIRM_VIOLATIONS', JSON.stringify(confirmBad.map((v) => ({ id: v.id, help: v.help }))));
  expect(confirmBad.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
});
