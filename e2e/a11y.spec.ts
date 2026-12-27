import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { sendNote, trackErrors, waitReady } from './helpers.ts';

async function seriousViolations(page: import('@playwright/test').Page) {
  const result = await new AxeBuilder({ page }).analyze();
  return result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
}

test.describe('无障碍（axe）', () => {
  test('首页与设置弹窗没有 serious / critical 违规', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '#读书 无障碍扫描用笔记：点击发送就落库。');
    await page.waitForTimeout(200);

    const home = await seriousViolations(page);
    if (home.length) console.log('HOME_VIOLATIONS', JSON.stringify(home.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => ({ target: n.target, html: n.html.slice(0, 180), sum: n.failureSummary?.slice(0, 200) })) })), null, 1));
    expect(home.map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    await page.getByRole('dialog').waitFor({ state: 'visible' });
    await page.waitForTimeout(300);

    const settings = await seriousViolations(page);
    if (settings.length) console.log('SETTINGS_VIOLATIONS', JSON.stringify(settings.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => ({ target: n.target, html: n.html.slice(0, 180), sum: n.failureSummary?.slice(0, 200) })) })), null, 1));
    expect(settings.map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    const dialog = page.getByRole('dialog', { name: '设置' });
    for (const name of ['快捷键', '智能', '导入导出', '笔记去重', '存储与缓存']) {
      await dialog.getByRole('button', { name }).click();
      await page.waitForTimeout(300);
      const pane = await seriousViolations(page);
      if (pane.length) console.log('SETTINGS_PANE_VIOLATIONS', name, JSON.stringify(pane.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => ({ target: n.target, html: n.html.slice(0, 180), sum: n.failureSummary?.slice(0, 200) })) })), null, 1));
      expect(pane.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    }
    expect(errors).toEqual([]);
  });

  test('每周回顾（含选周面板与全部笔记切换）没有 serious / critical 违规', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '#读书 无障碍扫描：每周回顾第一条。');
    await sendNote(page, '#产品 无障碍扫描：每周回顾第二条。');
    await sendNote(page, '#生活 无障碍扫描：每周回顾第三条。');
    await sendNote(page, '#工作 无障碍扫描：每周回顾第四条。');
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      location.hash = '#/weekly';
    });
    await expect(page.locator('.page-title')).toHaveText('每周回顾');
    await page.waitForTimeout(400);
    const weekly = await seriousViolations(page);
    if (weekly.length) console.log('WEEKLY_VIOLATIONS', JSON.stringify(weekly.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => ({ target: n.target, html: n.html.slice(0, 180), sum: n.failureSummary?.slice(0, 200) })) })), null, 1));
    expect(weekly.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    await page.getByRole('button', { name: '全部 4 条' }).click();
    await page.getByRole('button', { name: /选择周/ }).click();
    await expect(page.getByRole('menu', { name: '选择周' })).toBeVisible();
    await page.waitForTimeout(300);
    const picker = await seriousViolations(page);
    if (picker.length) console.log('WEEKLY_PICKER_VIOLATIONS', JSON.stringify(picker.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => ({ target: n.target, html: n.html.slice(0, 180), sum: n.failureSummary?.slice(0, 200) })) })), null, 1));
    expect(picker.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    expect(errors).toEqual([]);
  });
});
