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
    await sendNote(page, '#读书 无障碍扫描用卡片：点击发送就落库。');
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
    expect(errors).toEqual([]);
  });
});