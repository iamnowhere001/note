import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { ATLAS_COPY as COPY } from '../apps/web/src/design/learnAtlasCopy.ts';
import { sendNote, trackErrors, waitReady } from './helpers.ts';

async function seriousViolations(page: import('@playwright/test').Page) {
  const result = await new AxeBuilder({ page }).analyze();
  return result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
}

async function goHash(page: import('@playwright/test').Page, hash: string) {
  await page.evaluate((value) => {
    location.hash = value;
  }, hash);
}

test.describe('思维工具（脉络版）', () => {
  test('首页：三栏叙事带、九张板块卡、脉络入口、学习九讲内嵌与视图偏好', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    // 一串四组（ADR-0065）：记录 / 回看 / 书写 / 思考；知识库归「书写」、思维工具归「思考」
    const groupLabels = (await page.locator('.nav-group-label').allTextContents()).map((text) => text.trim());
    expect(groupLabels).toEqual(['记录', '回看', '书写', '思考']);
    // 回看组列出五个回看页入口（每日回顾 / 每周回顾 / 随机漫步 / 认知地图 / 记录统计）
    const navTexts = (await page.locator('.nav-item').allTextContents()).map((text) => text.trim());
    expect(navTexts).toEqual([
      '全部笔记',
      COPY.navReview,
      COPY.navWeekly,
      COPY.navRandom,
      COPY.navCognitiveMap,
      COPY.navStats,
      '知识库',
      COPY.navLearn,
    ]);
    await page.getByRole('button', { name: COPY.navLearn, exact: true }).click();
    await expect(page).toHaveURL(/#\/learn$/);
    await expect(page.locator('.tools-overview')).toBeVisible();
    await expect(page.locator('.tools-home-title')).toHaveText(COPY.toolsTitle);
    await expect(page.locator('.tools-home-stats')).toContainText('9 个板块 · 99 个工具 · 已读 0 / 99');
    await expect(page.locator('.tools-home-actions .btn-primary')).toHaveText(COPY.toolsRandom);
    await expect(page.locator('.tools-continue')).toContainText(COPY.toolsContinue);
    await expect(page.locator('.tools-continue')).toContainText('叙事');

    // 三栏叙事带：左卷首、右尾声、中九格总图入口
    await expect(page.locator('.tools-home-band')).toBeVisible();
    await expect(page.locator('.tools-band-bookend')).toHaveCount(2);
    await expect(page.locator('.tools-band-bookend').first()).toContainText(COPY.toolsPrefaceTag);
    await expect(page.locator('.tools-band-bookend').last()).toContainText(COPY.toolsEpilogueTag);
    // 卷首 / 尾声已拆解：卡片直接给「看拆解」入口与章节数，不再显示「未读 · 拆解 / 读原文」
    await expect(page.locator('.tools-band-bookend').first()).toContainText(COPY.toolsBookendOpen);
    await expect(page.locator('.tools-band-bookend').first()).toContainText('总纲 · 4 章');
    await expect(page.locator('.tools-band-bookend').last()).toContainText('出口 · 5 章');
    await expect(page.locator('.tools-band-bookend').first()).not.toContainText('未读');
    await expect(page.locator('.tools-band-title')).toHaveText(COPY.toolsOverviewBandTitle);
    await expect(page.locator('.tools-band-cell')).toHaveCount(9);
    await expect(page.locator('.tools-band-open')).toHaveText(`${COPY.toolsOverviewBandOpen} →`);
    await page.locator('.tools-band-open').click();
    await expect(page).toHaveURL(/#\/learn\/atlas$/);
    await expect(page.locator('.atlas-page')).toBeVisible();

    // 回到首页：九张卡片 + 每张卡片的「看脉络 →」
    await goHash(page, '#/learn');
    await expect(page.locator('.tools-overview')).toBeVisible();
    await expect(page.locator('.tools-group')).toHaveCount(9);
    await expect(page.locator('.tools-group-head')).toHaveCount(9);
    await expect(page.locator('.tools-card-atlas')).toHaveCount(9);
    const growthCard = page
      .locator('.tools-card')
      .filter({ has: page.locator('.tools-card-name', { hasText: '成长战略' }) });
    await expect(growthCard.locator('.tools-card-atlas')).toHaveAttribute('href', '#/learn/deep/growth');
    await expect(page.locator('.tools-row[href="#/learn/038"]')).toHaveCount(0);
    await expect(page.locator('.tools-panel')).toHaveCount(0);

    // 展开学习教育：讲次 + 学习九讲子类目；面板头露出看脉络
    const learningHead = page.locator('.tools-group-head').filter({
      has: page.locator('.tools-card-name', { hasText: '学习教育' }),
    });
    await learningHead.click();
    await expect(learningHead).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.tools-panel')).toHaveCount(1);
    await expect(page.locator('.tools-row[href="#/learn/038"]')).toContainText('认知负荷理论');
    await expect(page.locator('.tools-panel-atlas')).toHaveAttribute('href', '#/learn/deep/learning');
    await expect(page.locator('.tools-subcat-title').filter({ hasText: COPY.toolsNineTitle }).first()).toBeVisible();
    await expect(page.locator('.tools-nine-chapter')).toHaveCount(3);
    await expect(page.locator('.tools-nine-chapter .tools-row')).toHaveCount(9);
    expect(await page.evaluate(() => localStorage.getItem('note.tools.collapsed.v1'))).not.toContain('"learning"');
    await page.reload();
    await expect(page.locator('.tools-overview')).toBeVisible();
    await expect(page.locator('.tools-row[href="#/learn/038"]')).toBeVisible();
    await learningHead.click();
    await expect(page.locator('.tools-row[href="#/learn/038"]')).toHaveCount(0);
    await page.reload();
    await expect(page.locator('.tools-row[href="#/learn/038"]')).toHaveCount(0);

    // 01 基本世界观也有统一的「板块脉络」折叠行：层链预览（3 层），不再是单独的地基子类目
    const worldviewHead = page.locator('.tools-group-head').filter({
      has: page.locator('.tools-card-name', { hasText: '基本世界观' }),
    });
    await worldviewHead.click();
    const atlasToggle = page.locator('.tools-subcat-toggle-btn').filter({ hasText: COPY.sectionDeepRowTitle });
    await expect(atlasToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(atlasToggle).toContainText(COPY.sectionDeepDesc);
    await expect(page.locator('.tools-subcat-go')).toHaveAttribute('href', '#/learn/deep/worldview');
    await atlasToggle.click();
    await expect(atlasToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.sa-preview-row')).toHaveCount(3);
    await expect(page.locator('.sa-preview button')).toHaveCount(0);
    await expect(page.locator('.sa-preview')).toContainText('叙事');
    await atlasToggle.click();
    await expect(page.locator('.sa-preview-row')).toHaveCount(0);

    // 统计口径提示
    await page.locator('.tools-info-btn').click();
    await expect(page.locator('.tools-info-pop')).toContainText('100 讲');
    await page.keyboard.press('Escape');
    await expect(page.locator('.tools-info-pop')).toHaveCount(0);

    // 网格 / 列表切换并写入本机偏好
    await page.getByRole('button', { name: COPY.toolsViewList }).click();
    await expect(page.locator('.tools-grid.is-list')).toBeVisible();
    await expect(page.locator('.tools-grid.is-list .tools-card')).toHaveCount(9);
    await expect(page.locator('.tools-card-dir')).toHaveCount(1);
    expect(await page.evaluate(() => localStorage.getItem('note.tools.view.v1'))).toBe('list');
    await page.reload();
    await expect(page.locator('.tools-grid.is-list')).toBeVisible();
    await page.getByRole('button', { name: COPY.toolsViewGrid }).click();
    await expect(page.locator('.tools-grid.is-grid')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('首页：网格原地展开不滚走卡片、搜索命中/空态与全读完续读文案', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await goHash(page, '#/learn');
    await expect(page.locator('.tools-overview')).toBeVisible();
    const growthHead = page
      .locator('.tools-group-head')
      .filter({ has: page.locator('.tools-card-name', { hasText: '成长战略' }) });
    await page.locator('.tools-grid').evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await growthHead.click();
    await expect(growthHead).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.tools-panel')).toHaveCount(1);
    await page.waitForTimeout(350);
    const measure = () =>
      page.evaluate(() => {
        const card = [...document.querySelectorAll('.tools-card')].find((el) => el.textContent?.includes('成长战略'));
        const row2 = [...document.querySelectorAll('.tools-card')][3];
        const panel = document.querySelector('.tools-panel');
        if (!card || !row2 || !panel) throw new Error('missing tools layout nodes');
        const rect = (el: Element) => el.getBoundingClientRect();
        return {
          cardTop: rect(card).top,
          cardBottom: rect(card).bottom,
          panelTop: rect(panel).top,
          panelBottom: rect(panel).bottom,
          row2Top: rect(row2).top,
          viewportHeight: window.innerHeight,
        };
      });
    const wide = await measure();
    expect(wide.panelTop).toBeGreaterThanOrEqual(wide.cardBottom - 1);
    expect(wide.panelTop - wide.cardBottom).toBeLessThan(40);
    expect(wide.row2Top).toBeGreaterThanOrEqual(wide.panelBottom - 1);
    expect(wide.cardTop).toBeGreaterThanOrEqual(0);
    expect(wide.cardBottom).toBeLessThanOrEqual(wide.viewportHeight);

    await page.setViewportSize({ width: 800, height: 900 });
    await page.waitForTimeout(300);
    const mid = await measure();
    expect(mid.panelTop).toBeGreaterThanOrEqual(mid.cardBottom - 1);
    expect(mid.panelTop - mid.cardBottom).toBeLessThan(40);
    expect(
      await page.evaluate(
        () =>
          [...document.querySelectorAll('.tools-row-name')].filter((el) => el.scrollWidth > el.clientWidth + 1).length,
      ),
    ).toBe(0);

    await page.locator('.tools-panel-close').click();
    await expect(page.locator('.tools-panel')).toHaveCount(0);
    await expect(growthHead).toBeFocused();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);

    const search = page.locator('.tools-search-input');
    await search.fill('贝叶斯');
    await expect(page.locator('.tools-search-link')).toHaveCount(1);
    await expect(page.locator('.tools-search-count')).toContainText('找到 1 个工具');
    await expect(page.locator('.tools-search-link')).toHaveAttribute('href', '#/learn/025');
    await expect(page.locator('.tools-search-link mark')).toHaveText('贝叶斯');
    await search.fill('不存在的关键词xyz');
    await expect(page.locator('.tools-search-empty')).toContainText(COPY.toolsSearchEmpty);
    await page.locator('.tools-search-empty button').click();
    await expect(search).toHaveValue('');
    await search.fill('杠杆');
    await expect(page.locator('.tools-search-link').first()).toBeVisible();
    await search.press('Escape');
    await expect(page.locator('.tools-grid.is-grid .tools-card')).toHaveCount(9);
    await search.fill('贝叶斯');
    await search.press('Enter');
    await expect(page).toHaveURL(/#\/learn\/025$/);
    await expect(page.locator('.tools-reader-title')).toContainText('贝叶斯先验');

    await goHash(page, '#/learn');
    const ids = await page.evaluate(async () => {
      const res = await fetch('/tools/catalog.json');
      const catalog = (await res.json()) as {
        sections: { tools: { id: string }[] }[];
        bookends: { preface: { id: string }; epilogue: { id: string } };
      };
      return [
        ...catalog.sections.flatMap((section) => section.tools.map((tool) => tool.id)),
        catalog.bookends.preface.id,
        catalog.bookends.epilogue.id,
      ];
    });
    await page.evaluate((read) => {
      localStorage.setItem('note.learn.progress', JSON.stringify({ read, practiced: [] }));
    }, ids);
    await page.reload();
    await expect(page.locator('.tools-overview')).toBeVisible();
    await expect(page.locator('.tools-home-stats')).toContainText('已读 99 / 99');
    await expect(page.locator('.tools-continue-label')).toHaveText(COPY.toolsContinueRestart);
    await expect(page.locator('.tools-card.is-done')).toHaveCount(9);
    await expect(page.locator('.tools-band-bookend.is-read')).toHaveCount(2);
    expect(errors).toEqual([]);
  });

  test('阅读页：脉络位置回接、进度线、标记已读与返回首页恢复滚动', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await goHash(page, '#/learn');
    await expect(page.locator('.tools-overview')).toBeVisible();
    await page
      .locator('.tools-group-head')
      .filter({ has: page.locator('.tools-card-name', { hasText: '成长战略' }) })
      .click();
    const row = page.locator('.tools-row[href="#/learn/017"]');
    await row.scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    const beforeY = await page.evaluate(() => window.scrollY);
    await row.click();
    await expect(page).toHaveURL(/#\/learn\/017$/);
    await expect(page.locator('.tools-reader-title')).toHaveText('安全感');
    await expect(page.locator('.learn-back')).toHaveText(COPY.toolsBackHome);
    await expect(page.locator('.tools-reader-pathbar')).toContainText(COPY.toolsPathLabel);
    await expect(page.locator('.tools-reader-path-link')).toContainText('02 成长战略');
    await expect(page.locator('.tools-reader-path-link')).toContainText('第 1 层');

    await page.evaluate(() => window.scrollTo(0, 1800));
    await page.waitForTimeout(350);
    const scale = await page
      .locator('.tools-reader-progress-fill')
      .evaluate((el) => Number(/scaleX\(([^)]+)\)/.exec(el.style.transform)?.[1] ?? '0'));
    expect(scale).toBeGreaterThan(0.15);
    expect(scale).toBeLessThan(1);

    const endBtn = page.locator('.tools-read-end-btn');
    await endBtn.scrollIntoViewIfNeeded();
    await endBtn.click();
    await expect(endBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.learn-read-toggle')).toHaveAttribute('aria-pressed', 'true');

    await page.locator('.learn-back').click();
    await expect(page).toHaveURL(/#\/learn$/);
    await expect(row).toBeVisible();
    await expect(row).toHaveClass(/is-read/);
    await expect
      .poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - beforeY))
      .toBeLessThanOrEqual(4);

    // 直接访问讲次页时，脉络位置仍可一步回到所属板块脉络
    await goHash(page, '#/learn/038');
    await expect(page.locator('.tools-reader-title')).toHaveText('认知负荷理论');
    await expect(page.locator('.tools-reader-path-link')).toContainText('04 学习教育');
    await page.locator('.tools-reader-path-link').click();
    await expect(page).toHaveURL(/#\/learn\/deep\/learning\/038$/);
    await expect(page.locator('#sa-card-038')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('阅读页：正文只留文本、上一讲/下一讲、桥接与写笔记（思维工具标签）', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '#学习 认知负荷理论说工作记忆很窄，教学要减少外在负荷。');
    await goHash(page, '#/learn/038');
    await expect(page.locator('.tools-reader-title')).toHaveText('认知负荷理论');
    await expect(page.locator('.tools-reader-sub')).toHaveText('因为文具多，所以是差生');
    await expect(page.locator('.tools-reader-kicker')).toHaveText('04 学习教育 · 第 38 讲');
    await expect(page.locator('.tools-reader-meta')).toContainText('约');
    await expect(page.locator('.tools-reader .docs-image-el')).toHaveCount(0);
    await expect(page.locator('.tools-reader .docs-body')).not.toBeEmpty();
    await expect(page.locator('.tools-reader .docs-body')).not.toContainText('问答与留言');
    await expect(page.locator('.tools-reader .docs-body')).not.toContainText('读者留言');

    const readToggle = page.locator('.learn-read-toggle');
    await readToggle.click();
    await expect(readToggle).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => localStorage.getItem('note.learn.progress'))).toContain('038');

    const bridgeItem = page.locator('.learn-bridge-item').first();
    await expect(bridgeItem).toContainText('认知负荷理论说工作记忆很窄');
    await expect(bridgeItem.locator('.learn-mark').first()).toBeVisible();

    await page.locator('.learn-write-input').fill('教孩子时先清掉桌面的干扰，把带宽留给思考。');
    await expect(page.locator('.learn-write-hint')).toContainText('#思维工具/学习教育');
    await page.locator('.learn-write button[type="submit"]').click();
    await expect(page.locator('.learn-write-status')).toContainText(COPY.learnWriteDone);
    await page.locator('.learn-write-status button').click();
    await expect(page).toHaveURL(/#\/$/);
    const card = page.locator('.memo-item', { hasText: '教孩子时先清掉桌面的干扰' });
    await expect(card).toHaveCount(1);
    await expect(card).toContainText('#思维工具/学习教育');

    await goHash(page, '#/learn/001');
    await expect(page.locator('.tools-reader-title')).toHaveText('叙事');
    await page.locator('.learn-pager-btn.is-next').click();
    await expect(page).toHaveURL(/#\/learn\/002$/);
    await expect(page.locator('.tools-reader-title')).toHaveText('重尾');
    await page.locator('.learn-pager-btn').first().click();
    await expect(page).toHaveURL(/#\/learn\/001$/);
    expect(errors).toEqual([]);
  });

  test('延伸阅读：从讲次进入子文档并回到父讲', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await goHash(page, '#/learn/001');
    const related = page.locator('.tools-related-link').first();
    await expect(related).toBeVisible();
    const parentTitle = await related.textContent();
    await related.click();
    await expect(page).toHaveURL(/#\/learn\/r-/);
    await expect(page.locator('.tools-reader-kicker')).toContainText('延伸阅读');
    await expect(page.locator('.tools-reader .docs-body')).not.toBeEmpty();
    await page.locator('.learn-back').click();
    await expect(page).toHaveURL(/#\/learn\/001$/);
    await expect(page.locator('.tools-reader-title')).toHaveText('叙事');
    expect(parentTitle).toContain('叙事');
    expect(errors).toEqual([]);
  });

  test('九板块总图：8 板块 + 基座 6 基石 + 卷首尾声门，选中亮关系，右栏 CTA 进脉络/拆解', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await goHash(page, '#/learn/atlas');
    await expect(page.locator('.atlas-page')).toBeVisible();
    await expect(page.locator('.atlas-title')).toHaveText(COPY.atlasOverviewTitle);
    await expect(page.locator('.atlas-node')).toHaveCount(8);
    await expect(page.locator('.atlas-stone')).toHaveCount(6);
    await expect(page.locator('.atlas-gate')).toHaveCount(2);
    await expect(page.locator('.atlas-base-name')).toHaveText('基本世界观');
    await expect(page.locator('.atlas-side-title')).toHaveText(COPY.atlasPreviewTitle);

    // 选中成长战略：右栏给出层链、基石与 4 对互接，主按钮进入板块脉络
    await page.locator('.atlas-node--growth').click();
    await expect(page.locator('.atlas-node--growth')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.atlas-side-title')).toHaveText('成长战略');
    await expect(page.locator('.atlas-side-facts')).toContainText('踩 4 块基石');
    await expect(page.locator('.atlas-side-body')).toContainText(COPY.atlasPanelRelations);
    await page.getByRole('button', { name: `${COPY.atlasEnterSection} →` }).click();
    await expect(page).toHaveURL(/#\/learn\/deep\/growth$/);
    await expect(page.locator('.sa-page')).toBeVisible();
    await expect(page.locator('.sa-title')).toContainText('成长战略');

    // 回到总图：选基石 006，右栏给托举板块并可直接读基石原文 / 进 01 脉络
    await goHash(page, '#/learn/atlas');
    await expect(page.locator('.atlas-page')).toBeVisible();
    await page.locator('.atlas-stone').filter({ hasText: '内核' }).click();
    await expect(page.locator('.atlas-side-title')).toHaveText('内核');
    await expect(page.locator('.atlas-side-actions .btn-primary')).toContainText(COPY.atlasStoneOpen);
    await page.getByRole('button', { name: new RegExp(COPY.atlasStoneBack) }).click();
    await expect(page).toHaveURL(/#\/learn\/deep\/worldview\/006$/);
    await expect(page.locator('#sa-card-006')).toBeVisible();

    // 回到总图：选卷首门，看关联 9 板块并进入拆解
    await goHash(page, '#/learn/atlas');
    await page.locator('.atlas-gate-preface').click();
    await expect(page.locator('.atlas-side-body')).toContainText(COPY.atlasBookendLinked);
    await expect(page.locator('.atlas-side-list li')).toHaveCount(9);
    await page.getByRole('button', { name: `${COPY.atlasBookendOpen} →` }).click();
    await expect(page).toHaveURL(/#\/learn\/atlas\/preface$/);
    await expect(page.locator('.bk-page')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('01 基本世界观并入脉络：旧 diji 兼容、左图右读、接线托举八板块、自检与回览', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await goHash(page, '#/learn/deep/worldview');
    await expect(page.locator('.sa-page')).toBeVisible();
    await expect(page.locator('.fd-kicker')).toHaveText('01 基本世界观 · 板块脉络');
    await expect(page.locator('.sa-title')).toContainText('基本世界观');
    await expect(page.locator('.sa-tab')).toHaveCount(2);
    await expect(page.locator('.sa-group')).toHaveCount(3);
    await expect(page.locator('.sa-node')).toHaveCount(6);
    await expect(page.locator('.sa-read')).toBeVisible();
    await expect(page.locator('.sa-question-list .sa-question')).toHaveCount(6);

    // 默认选中第一讲：读法包含推翻的默认、三段阅读与两项事实
    const firstCard = page.locator('.sa-card').first();
    await expect(firstCard.locator('.sa-card-name')).toContainText('叙事');
    await expect(firstCard.locator('.sa-overturns')).toBeVisible();
    await expect(firstCard.locator('.sa-reading p')).toHaveCount(3);
    await expect(firstCard.locator('.sa-fact')).toHaveCount(2);
    await expect(firstCard.locator('.sa-ask')).toContainText('目标函数');

    // 点另一节点：右栏切换并同步地址；再点层标题切层概览
    await page.locator('#sa-node-004').click();
    await expect(page).toHaveURL(/#\/learn\/deep\/worldview\/004$/);
    await expect(page.locator('#sa-card-004 .sa-card-name')).toContainText('约束');
    await page.locator('.sa-layer-head').first().click();
    await expect(page.locator('.sa-layer-overview')).toBeVisible();
    await expect(page).toHaveURL(/#\/learn\/deep\/worldview$/);
    await page.locator('.sa-layer-tool').first().click();
    await expect(page.locator('.sa-card')).toBeVisible();

    // 自检：点一行切换右栏读法
    await page.locator('.sa-question').first().click();
    await expect(page.locator('.sa-node.is-active')).toHaveCount(1);
    await expect(page).toHaveURL(/#\/learn\/deep\/worldview\/\d{3}$/);

    // 接线：01 托举八个板块 + 24 条托举 + 两篇书挡；点基石回 01 对应讲，点书挡进拆解
    await page.getByRole('tab', { name: COPY.sectionAtlasTabWiring }).click();
    await expect(page.locator('.sa-panel-wiring')).toBeVisible();
    await expect(page.locator('.sa-wire-block')).toHaveCount(2);
    await expect(page.locator('.sa-wire-section')).toHaveCount(8);
    await expect(page.locator('.sa-wire-stone')).toHaveCount(24);
    await expect(page.locator('.sa-wire-bookend')).toHaveCount(2);
    await page.locator('.sa-wire-bookend .sa-wire-target').first().click();
    await expect(page).toHaveURL(/#\/learn\/atlas\/preface\/[a-z-]+$/);
    await goHash(page, '#/learn/deep/worldview');
    await page.getByRole('tab', { name: COPY.sectionAtlasTabWiring }).click();
    await page.locator('.sa-wire-stone-chip').filter({ hasText: '006' }).first().click();
    await expect(page).toHaveURL(/#\/learn\/006$/);
    await expect(page.locator('.tools-reader-title')).toHaveText('内核');
    await expect(page.locator('.learn-back')).toHaveText(COPY.toolsBackAtlas);
    await page.locator('.learn-back').click();
    await expect(page).toHaveURL(/#\/learn\/deep\/worldview\/006$/);
    await expect(page.locator('#sa-card-006 .sa-card-name')).toContainText('内核');

    // 旧地址 #/learn/diji/006 兼容：定位 006，读原文后返回为板块脉络并带已读印记
    await goHash(page, '#/learn/diji/006');
    await expect(page.locator('#sa-card-006 .sa-card-name')).toContainText('内核');
    await page.locator('#sa-card-006 .sa-open-tool').click();
    await expect(page).toHaveURL(/#\/learn\/006$/);
    await expect(page.locator('.tools-reader-title')).toHaveText('内核');
    await expect(page.locator('.learn-back')).toHaveText(COPY.toolsBackAtlas);
    await expect(page.locator('.tools-reader .docs-body')).not.toContainText('问答与留言');
    await page.locator('.learn-read-toggle').click();
    await page.locator('.learn-back').click();
    await expect(page).toHaveURL(/#\/learn\/deep\/worldview\/006$/);
    await expect(page.locator('#sa-card-006 .sa-read-mark')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('板块脉络 02–09：层链预览、左图右读切换、基石/互接/书挡接线、自检与各板块深链', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await goHash(page, '#/learn');
    await expect(page.locator('.tools-overview')).toBeVisible();

    // 首页：成长战略展开层链预览（4 层）+ 看脉络直达
    await page
      .locator('.tools-group-head')
      .filter({ has: page.locator('.tools-card-name', { hasText: '成长战略' }) })
      .click();
    const deepToggle = page.locator('.tools-subcat-toggle-btn').filter({ hasText: '板块脉络' });
    await expect(deepToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.sa-preview-row')).toHaveCount(0);
    const growthGo = page.locator('.tools-subcat-go').filter({ hasText: COPY.sectionDeepOpen });
    await expect(growthGo).toHaveAttribute('href', '#/learn/deep/growth');
    await deepToggle.click();
    await expect(deepToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.sa-preview-row')).toHaveCount(4);
    await expect(page.locator('.sa-preview')).toContainText('安全感');
    await expect(page.locator('.sa-preview button')).toHaveCount(0);

    await growthGo.click();
    await expect(page).toHaveURL(/#\/learn\/deep\/growth$/);
    await expect(page.locator('.fd-kicker')).toHaveText('02 成长战略 · 板块脉络');
    await expect(page.locator('.sa-title')).toContainText('成长战略：');
    await expect(page.locator('.sa-group')).toHaveCount(4);
    await expect(page.locator('.sa-node')).toHaveCount(15);
    const growthCard = page.locator('#sa-card-017');
    await expect(growthCard.locator('.sa-card-name')).toContainText('安全感');
    await expect(growthCard.locator('.sa-reading p')).toHaveCount(2);
    await expect(growthCard.locator('.sa-fact')).toHaveCount(2);
    await expect(growthCard.locator('.sa-ask')).toContainText('没安全感');

    // 节点点击：右栏切换 + replaceState 深链
    await page.locator('#sa-node-018').click();
    await expect(page).toHaveURL(/#\/learn\/deep\/growth\/018$/);
    await expect(page.locator('.sa-card-name')).not.toContainText('安全感');

    // 层标题切层概览，再点层内讲次回首
    await page.locator('.sa-layer-head').first().click();
    await expect(page.locator('.sa-layer-overview')).toBeVisible();
    await page.locator('.sa-layer-tool').first().click();
    await expect(page.locator('.sa-card')).toBeVisible();

    // 去读原文：返回文案为板块脉络，读后回原脉络定位并显示已读印记
    await page.locator('.sa-open-tool').click();
    await expect(page).toHaveURL(/#\/learn\/\d{3}$/);
    await expect(page.locator('.tools-reader .docs-image-el')).toHaveCount(0);
    await expect(page.locator('.tools-reader .docs-body')).not.toContainText('问答与留言');
    await expect(page.locator('.learn-back')).toHaveText(COPY.toolsBackAtlas);
    await page.locator('.learn-read-toggle').click();
    await page.locator('.learn-back').click();
    await expect(page).toHaveURL(/#\/learn\/deep\/growth\/\d{3}$/);
    await expect(page.locator('.sa-card .sa-read-mark')).toBeVisible();

    // 接线：踩 4 块基石 + 4 对互接 + 2 篇书挡；基石进 01 定位，互接进目标板块脉络
    await goHash(page, '#/learn/deep/growth');
    await page.getByRole('tab', { name: COPY.sectionAtlasTabWiring }).click();
    await expect(page.locator('.sa-wire-block')).toHaveCount(3);
    await expect(page.locator('.sa-wire-row')).toHaveCount(6);
    await expect(page.locator('.sa-relation-item')).toHaveCount(4);
    await expect(page.locator('.sa-wire-block').filter({ hasText: COPY.sectionAtlasWiringGroundsTitle })).toBeVisible();
    await expect(
      page.locator('.sa-wire-block').filter({ hasText: COPY.sectionAtlasWiringRelationsTitle }),
    ).toBeVisible();
    await expect(
      page.locator('.sa-wire-block').filter({ hasText: COPY.sectionAtlasWiringBookendsTitle }),
    ).toBeVisible();
    await page.locator('.sa-wire-row .sa-wire-target').filter({ hasText: '006' }).click();
    await expect(page).toHaveURL(/#\/learn\/deep\/worldview\/006$/);
    await goHash(page, '#/learn/deep/growth');
    await page.getByRole('tab', { name: COPY.sectionAtlasTabWiring }).click();
    await page.locator('.sa-relation-item .sa-wire-section').filter({ hasText: '决策判断' }).click();
    await expect(page).toHaveURL(/#\/learn\/deep\/decision$/);
    await expect(page.locator('.sa-title')).toContainText('决策判断');

    // 自检 6 问：点一行定位对应讲次
    await expect(page.locator('.sa-question-list .sa-question')).toHaveCount(6);
    await page.locator('.sa-question').first().click();
    await expect(page.locator('.sa-card')).toBeVisible();
    await expect(page).toHaveURL(/#\/learn\/deep\/decision\/\d{3}$/);

    // 各板块深链回原文与数据规模
    const sections: [string, string, number, number][] = [
      ['decision', '028', 4, 16],
      ['learning', '038', 4, 10],
      ['money', '050', 4, 10],
      ['society', '064', 4, 14],
      ['leader', '077', 4, 10],
      ['evolution', '084', 3, 8],
      ['meta', '097', 4, 10],
    ];
    for (const [sectionId, toolId, groups, nodes] of sections) {
      await goHash(page, `#/learn/deep/${sectionId}/${toolId}`);
      await expect(page.locator('.sa-card')).toHaveCount(1);
      await expect(page.locator('.sa-group')).toHaveCount(groups);
      await expect(page.locator('.sa-node')).toHaveCount(nodes);
      await expect(page.locator(`#sa-card-${toolId}`)).toBeVisible();
    }
    await goHash(page, '#/learn/deep/evolution/084');
    await expect(page.locator('.sa-card-name')).toContainText('邻近可能');
    await page.locator('.sa-open-tool').click();
    await expect(page).toHaveURL(/#\/learn\/084$/);
    await expect(page.locator('.tools-reader-title')).toContainText('邻近可能');
    expect(errors).toEqual([]);
  });

  test('卷首 / 尾声拆解：章节导航、原生模块、九板块关联与回原文/看拆解', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await goHash(page, '#/learn/atlas/preface');
    await expect(page.locator('.bk-page')).toBeVisible();
    await expect(page.locator('.bk-title')).toBeVisible();
    await expect(page.locator('.bk-switch-btn')).toHaveCount(2);
    await expect(page.locator('.bk-chapter-btn')).toHaveCount(4);
    await expect(page.locator('.bk-quote')).toBeVisible();
    await expect(page.locator('.bk-prose p').first()).toBeVisible();

    // 第 1 章：三种解法
    await expect(page.locator('.bk-path')).toHaveCount(3);
    await expect(page.locator('.bk-related-list li').first()).toBeVisible();
    // 第 2 章：系统四件套
    await page.locator('.bk-chapter-btn').nth(1).click();
    await expect(page).toHaveURL(/#\/learn\/atlas\/preface\/system$/);
    await expect(page.locator('.bk-piece')).toHaveCount(4);
    await expect(page.locator('.bk-piece .bk-chip').first()).toBeVisible();
    // 第 3 章：九大板块路线
    await page.locator('.bk-chapter-btn').nth(2).click();
    await expect(page).toHaveURL(/#\/learn\/atlas\/preface\/nine$/);
    await expect(page.locator('.bk-route')).toHaveCount(9);
    await expect(page.locator('.bk-route').first()).toContainText('01 基本世界观');
    // 第 4 章：小乘 → 大乘
    await page.locator('.bk-chapter-btn').nth(3).click();
    await expect(page).toHaveURL(/#\/learn\/atlas\/preface\/mahayana$/);
    await expect(page.locator('.bk-level')).toHaveCount(2);
    // 总表 9 行：点一行进入板块脉络
    await expect(page.locator('.bk-matrix-row')).toHaveCount(9);
    const matrixSection = page.locator('.bk-matrix-section').first();
    const sectionHrefText = await matrixSection.textContent();
    await matrixSection.click();
    await expect(page).toHaveURL(/#\/learn\/deep\/[a-z]+$/);
    expect(sectionHrefText).toContain('→');

    // 章节关联板块：点一条进入对应板块脉络
    await goHash(page, '#/learn/atlas/preface');
    await page.locator('.bk-related-link').first().click();
    await expect(page).toHaveURL(/#\/learn\/deep\/[a-z]+$/);

    // 读原篇：阅读页出现「看拆解」回接，返回文案为返回卷首拆解
    await goHash(page, '#/learn/atlas/preface');
    await page.locator('.bk-source-btn').click();
    await expect(page).toHaveURL(/#\/learn\/preface$/);
    await expect(page.locator('.learn-back')).toHaveText(COPY.toolsBackPreface);
    await expect(page.locator('.tools-reader-pathbar')).toContainText(COPY.toolsBookendAtlasOpen);
    await page.locator('.tools-reader-path-link').click();
    await expect(page).toHaveURL(/#\/learn\/atlas\/preface$/);

    // 尾声：5 章，三类悬崖（2）/ 探索与生发（2）/ 三重检验 + 回路 / 副产品 / 收束
    await page.locator('.bk-switch-btn').filter({ hasText: COPY.toolsEpilogueTag }).click();
    await expect(page).toHaveURL(/#\/learn\/atlas\/epilogue$/);
    await expect(page.locator('.bk-chapter-btn')).toHaveCount(5);
    await expect(page.locator('.bk-cliff')).toHaveCount(2);
    await page.locator('.bk-chapter-btn').nth(1).click();
    await expect(page).toHaveURL(/#\/learn\/atlas\/epilogue\/explore-generate$/);
    await expect(page.locator('.bk-meaning')).toHaveCount(2);
    await page.locator('.bk-chapter-btn').nth(2).click();
    await expect(page).toHaveURL(/#\/learn\/atlas\/epilogue\/three-tests$/);
    await expect(page.locator('.bk-test')).toHaveCount(3);
    await expect(page.locator('.bk-loop-step')).toHaveCount(5);
    await page.locator('.bk-chapter-btn').nth(3).click();
    await expect(page).toHaveURL(/#\/learn\/atlas\/epilogue\/byproducts$/);
    await expect(page.locator('.bk-byproduct')).toHaveCount(6);
    await expect(page.locator('.bk-byproduct .bk-tool-inline').first()).toBeVisible();
    await page.locator('.bk-chapter-btn').nth(4).click();
    await expect(page).toHaveURL(/#\/learn\/atlas\/epilogue\/narrative$/);
    await expect(page.locator('.bk-closing')).toBeVisible();
    await expect(page.locator('.bk-matrix-row')).toHaveCount(9);
    await expect(page.locator('.bk-matrix-cell.is-current')).toHaveCount(9);
    expect(errors).toEqual([]);
  });

  test('移动端：总图竖向谱系、书挡横向章节、板块脉络层条与层概览', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await goHash(page, '#/learn/atlas');
    await expect(page.locator('.atlas-page')).toBeVisible();
    await expect(page.locator('.atlas-stage')).toBeHidden();
    await expect(page.locator('.atlas-mobile-list')).toBeVisible();
    await expect(page.locator('.atlas-mobile-item')).toHaveCount(11);
    await expect(page.locator('.atlas-mobile-stone')).toHaveCount(6);
    await page.locator('.atlas-mobile-item').filter({ hasText: COPY.toolsEpilogueTag }).click();
    await expect(page).toHaveURL(/#\/learn\/atlas\/epilogue$/);
    await expect(page.locator('.bk-page')).toBeVisible();
    await expect(page.locator('.bk-chapter-btn').first()).toBeVisible();

    await goHash(page, '#/learn/deep/growth');
    await expect(page.locator('.sa-page')).toBeVisible();
    await expect(page.locator('.sa-mobile-bar')).toBeVisible();
    await expect(page.locator('.sa-mobile-layer')).toHaveCount(4);
    await page.locator('.sa-mobile-layer').nth(1).click();
    await expect(page.locator('.sa-layer-overview')).toBeVisible();
    await page.locator('.sa-layer-tool').first().click();
    await expect(page.locator('.sa-card')).toBeVisible();
    await expect(page.locator('.sa-mobile-pager')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('思维工具首页、总图、脉络、卷首尾声与阅读页没有 serious / critical 无障碍违规（含深色）', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await goHash(page, '#/learn');
    await expect(page.locator('.tools-overview')).toBeVisible();
    await page.waitForTimeout(300);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    await page.locator('.tools-search-input').fill('贝叶斯');
    await expect(page.locator('.tools-search-link')).toHaveCount(1);
    await page.waitForTimeout(200);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    await page.locator('.tools-search-input').fill('');
    await page
      .locator('.tools-group-head')
      .filter({ has: page.locator('.tools-card-name', { hasText: '基本世界观' }) })
      .click();
    await expect(page.locator('.tools-panel')).toBeVisible();
    await page.waitForTimeout(200);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    await goHash(page, '#/learn/038');
    await expect(page.locator('.tools-reader-title')).toHaveText('认知负荷理论');
    await page.waitForTimeout(400);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    for (const hash of [
      '#/learn/atlas',
      '#/learn/atlas/preface',
      '#/learn/atlas/epilogue',
      '#/learn/deep/worldview/006',
      '#/learn/deep/growth/009',
    ]) {
      await goHash(page, hash);
      await page.waitForTimeout(300);
      expect(
        (await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`),
        hash,
      ).toEqual([]);
    }

    await page.evaluate(() => localStorage.setItem('note.theme', 'dark'));
    await goHash(page, '#/learn');
    await page.reload();
    await expect(page.locator('.tools-overview')).toBeVisible();
    await page.waitForTimeout(300);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    for (const hash of [
      '#/learn/atlas',
      '#/learn/atlas/preface',
      '#/learn/deep/growth/009',
      '#/learn/deep/society/064',
      '#/learn/deep/meta/097',
    ]) {
      await goHash(page, hash);
      await page.waitForTimeout(300);
      expect(
        (await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`),
        hash,
      ).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
});
