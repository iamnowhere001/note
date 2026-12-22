import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { sendNote, trackErrors, waitReady } from './helpers.ts';

async function seriousViolations(page: Page) {
  // 等 view-in 入场动画（260ms）走完，避免把半透明中间帧当成对比度缺陷
  await page.waitForTimeout(340);
  const result = await new AxeBuilder({ page }).analyze();
  return result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
}

async function openMap(page: Page): Promise<void> {
  await page.evaluate(() => {
    location.hash = '#/map';
  });
  await expect(page).toHaveURL(/#\/map$/);
  await expect(page.locator('.map-layout')).toBeVisible();
}

test.describe('认知地图：把卡片汇成一片等高线地形（M43-01）', () => {
  test('没有卡片时给出空态，点「去写一张」回到时间线', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/map';
    });
    await expect(page.locator('.map-empty-title')).toHaveText(COPY.mapEmptyTitle);
    await expect(page.locator('.map-empty-desc')).toHaveText(COPY.mapEmptyDesc);
    await page.getByRole('button', { name: COPY.mapEmptyAction }).click();
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.locator('[aria-label="卡片内容"][contenteditable]')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('从随机漫步或侧栏进入：标签成高地、本机推演解读、选中高地看牵引与代表卡片、Esc 与返回总览', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '#读书 卡片笔记写作法：记下来只是开始，愿意回头看才算数，重读旧卡片时才发现很多想法早就写过。');
    await sendNote(page, '#读书 重读《卡片笔记写作法》：旧卡片愿意回头看才算数，记下来只是开始。');
    await sendNote(page, '#读书 读《思考，快与慢》：系统一快而直觉，系统二慢而费力。');
    await sendNote(page, '#产品 本地优先意味着点发送就落库，不等网络。');
    await sendNote(page, '#产品 随机漫步应该沿着内容线索走，每一步都说明两张卡片为什么相近。');
    await sendNote(page, '#产品 #读书 把产品设计写成可以复查的笔记，读书时也顺手记下能用的方法。');

    // 主入口：随机漫步页头的「认知地图」
    await page.getByRole('button', { name: COPY.navRandom, exact: true }).click();
    await expect(page).toHaveURL(/#\/random$/);
    await page.locator('.walk-map-entry').click();
    await expect(page).toHaveURL(/#\/map$/);
    await expect(page.locator('.map-node')).toHaveCount(2);
    await expect(page.locator('.map-stage-name')).toContainText(COPY.mapStageKicker);
    await expect(page.locator('.map-badge')).toHaveText(COPY.mapBadgeLocal);
    await expect(page.locator('.map-reading-text')).toContainText('你的 6 张卡片汇成了 2 片高地');
    await expect(page.locator('.map-stats')).toContainText(COPY.mapStatNotes);
    await expect(page.locator('.map-stats')).toContainText('6');
    await expect(page.locator('.map-region-row')).toHaveCount(2);
    expect(await seriousViolations(page)).toEqual([]);

    // 点金点：节点 aria-pressed、详情面板、字段与牵引百分比
    const node = page.locator('.map-node').first();
    await node.click();
    await expect(node).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.map-panel-kicker')).toHaveText(COPY.mapRegionTagKicker);
    await expect(page.locator('.map-detail-title')).not.toBeEmpty();
    await expect(page.locator('.map-detail-facts')).toContainText('张卡片');
    const peer = page.locator('.map-peer');
    expect(await peer.count()).toBeGreaterThanOrEqual(1);
    await expect(peer.first()).toContainText('%');
    await expect(page.locator('.map-edge-label')).toContainText(`${COPY.mapEdgePrefix} `);
    await expect(page.locator('.map-sample')).toHaveCount(3);
    expect(await seriousViolations(page)).toEqual([]);

    // Esc 回到总览；从「高地一览」再进详情，再点「全部高地」返回
    await page.keyboard.press('Escape');
    await expect(page.locator('.map-region-list')).toBeVisible();
    await expect(node).toHaveAttribute('aria-pressed', 'false');
    await page.locator('.map-region-row').first().click();
    await expect(page.locator('.map-back')).toBeVisible();
    await page.locator('.map-back').click();
    await expect(page.locator('.map-region-list')).toBeVisible();

    // 代表卡片跳到时间线对应卡片
    await page.locator('.map-region-row').first().click();
    const sampleText = (await page.locator('.map-sample-text').first().innerText()).trim();
    await page.locator('.map-sample').first().click();
    await expect(page).toHaveURL(/#\/note\//);
    await expect(page.locator('.memo-item', { hasText: sampleText.slice(0, 8) }).first()).toBeVisible();

    // 侧栏一级入口也能回到认知地图，并可从标签高地跳到标签页
    await page
      .getByRole('navigation', { name: COPY.navMainLabel })
      .getByRole('button', { name: COPY.navCognitiveMap, exact: true })
      .click();
    await expect(page).toHaveURL(/#\/map$/);
    await page.locator('.map-node').first().click();
    await page.getByRole('button', { name: COPY.mapOpenTag }).click();
    await expect(page).toHaveURL(/#\/tags\//);
    expect(errors).toEqual([]);
  });

  test('缩放与复位；从一片高地开始漫步：写入会话并直接落到随机漫步的第一步', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '#睡眠 睡眠质量差的时候，白天注意力会明显下降，晚上更该少看屏幕。');
    await sendNote(page, '#睡眠 睡眠不足会让情绪变得急躁，先把作息稳住再谈效率。');
    await sendNote(page, '#投资 定投指数基金十年，最重要的不是择时而是拿得住。');

    await openMap(page);
    await expect(page.locator('.map-node')).toHaveCount(2);
    const scene = page.locator('.map-scene');
    await expect(scene).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
    await page.getByRole('button', { name: COPY.mapZoomIn }).click();
    await expect(scene).toHaveAttribute('style', /scale\(1\.35\)/);
    await page.getByRole('button', { name: COPY.mapZoomReset }).click();
    await expect(scene).toHaveAttribute('style', /scale\(1\)/);

    await page.locator('.map-node').first().click();
    await expect(page.locator('.map-walk-btn')).toBeVisible();
    await page.locator('.map-walk-btn').click();
    await expect(page).toHaveURL(/#\/random$/);
    await expect(page.locator('.walk-stage')).toBeVisible();
    await expect(page.locator('.walk-trail-rail .walk-trail-item')).toHaveCount(1);
    const session = await page.evaluate(() => sessionStorage.getItem('note.walk.session') ?? '');
    expect(session).toContain('"mode":"trace"');
    expect(session).toContain('"noteId"');
    expect(errors).toEqual([]);
  });
});