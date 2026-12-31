import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { sendNote, trackErrors, waitReady } from './helpers.ts';

async function seriousViolations(page: Page) {
  // 等 view-in 入场动画（120ms）走完，避免把半透明中间帧当成对比度缺陷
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

test.describe('认知地图：把笔记汇成一片等高线地形（M43-01）', () => {
  test('没有笔记时给出空态，点「去写一条」回到时间线', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/map';
    });
    await expect(page.locator('.map-empty-title')).toHaveText(COPY.mapEmptyTitle);
    await expect(page.locator('.map-empty-desc')).toHaveText(COPY.mapEmptyDesc);
    await page.getByRole('button', { name: COPY.mapEmptyAction }).click();
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.locator('[aria-label="笔记内容"][contenteditable]')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('从侧栏进入：标签成高地、本机推演解读、选中高地看牵引与代表笔记、Esc 与返回总览', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '#读书 卡片笔记写作法：记下来只是开始，愿意回头看才算数，重读旧笔记时才发现很多想法早就写过。');
    await sendNote(page, '#读书 重读《卡片笔记写作法》：旧笔记愿意回头看才算数，记下来只是开始。');
    await sendNote(page, '#读书 读《思考，快与慢》：系统一快而直觉，系统二慢而费力。');
    await sendNote(page, '#产品 本地优先意味着点发送就落库，不等网络。');
    await sendNote(page, '#产品 随机漫步应该沿着内容线索走，每一步都说明两条笔记为什么相近。');
    await sendNote(page, '#产品 #读书 把产品设计写成可以复查的笔记，读书时也顺手记下能用的方法。');

    // 主入口：侧栏「回看」组「认知地图」
    await page
      .getByRole('navigation', { name: COPY.navMainLabel })
      .getByRole('button', { name: COPY.navCognitiveMap, exact: true })
      .click();
    await expect(page).toHaveURL(/#\/map$/);
    await expect(page.locator('.map-node')).toHaveCount(2);
    await expect(page.locator('.map-stage-name')).toContainText(COPY.mapStageKicker);
    await expect(page.locator('.map-badge')).toHaveText(COPY.mapBadgeLocal);
    await expect(page.locator('.map-reading-text')).toContainText('你的 6 条笔记汇成了 2 片高地');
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
    await expect(page.locator('.map-detail-facts')).toContainText('条笔记');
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

    // 代表笔记跳到时间线对应笔记
    await page.locator('.map-region-row').first().click();
    const sampleText = (await page.locator('.map-sample-text').first().innerText()).trim();
    await page.locator('.map-sample').first().click();
    await expect(page).toHaveURL(/#\/note\//);
    await expect(page.locator('.memo-item', { hasText: sampleText.slice(0, 8) }).first()).toBeVisible();

    // 侧栏回看组入口也能回到认知地图，并可从标签高地跳到标签页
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

  test('面板切换归还焦点、保存地形图导出 SVG、放大后可拖动平移并双击复位', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '#读书 卡片笔记写作法：记下来只是开始，愿意回头看才算数，重读旧笔记时才发现很多想法早就写过。');
    await sendNote(page, '#读书 重读《卡片笔记写作法》：旧笔记愿意回头看才算数，记下来只是开始。');
    await sendNote(page, '#产品 本地优先意味着点发送就落库，不等网络。');
    await sendNote(page, '#产品 #读书 把产品设计写成可以复查的笔记，读书时也顺手记下能用的方法，愿意回头看。');

    await openMap(page);
    await expect(page.locator('.map-node')).toHaveCount(2);
    // 总览：高地一览在舞台下方通栏索引，不再塞进右侧旁白面板
    await expect(page.locator('.map-panel .map-region-list')).toHaveCount(0);
    await expect(page.locator('.map-layout > .map-index')).toBeVisible();
    const row = page.locator('.map-region-row').first();
    await expect(row.locator('.map-region-rise')).toHaveText(/^\+\d+$/);
    await expect(row).toHaveAccessibleName(/近 30 天 \+\d+/);
    await expect(page.locator('.map-highlights')).toContainText(COPY.mapHighlightStrongest);

    // 从总览点进详情：焦点落到「全部高地」；返回后焦点回到原触发项
    await row.click();
    await expect(page.locator('.map-back')).toBeFocused();
    await page.locator('.map-back').click();
    await expect(row).toBeFocused();

    // 保存地形图：下载独立 SVG，包含标题、高地名与等高线路径
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: COPY.mapExport }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^note-map-\d{8}\.svg$/);
    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    const svg = readFileSync(filePath, 'utf8');
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain(COPY.mapExportTitle);
    expect(svg).toContain('读书');
    expect(svg).toContain('产品');
    expect(svg).toMatch(/<path d="M/);
    expect(svg).not.toContain('NaN');

    // 放大后鼠标拖动平移；双击空白回到 1 倍
    const scene = page.locator('.map-scene');
    const canvas = page.locator('.map-canvas');
    await page.getByRole('button', { name: COPY.mapZoomIn }).click();
    await expect(scene).toHaveAttribute('style', /scale\(1\.35\)/);
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    const before = await scene.getAttribute('style');
    await page.mouse.move(box!.x + 24, box!.y + 24);
    await page.mouse.down();
    await page.mouse.move(box!.x + 84, box!.y + 54, { steps: 4 });
    await page.mouse.up();
    await expect(scene).not.toHaveAttribute('style', before ?? '');
    await page.mouse.dblclick(box!.x + 24, box!.y + 24);
    await expect(scene).toHaveAttribute('style', /scale\(1\)/);
    expect(errors).toEqual([]);
  });
});