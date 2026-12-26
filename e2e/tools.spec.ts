import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { sendNote, trackErrors, waitReady } from './helpers.ts';

async function seriousViolations(page: import('@playwright/test').Page) {
  const result = await new AxeBuilder({ page }).analyze();
  return result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
}

test.describe('思维工具（原探索利用）', () => {
  test('侧栏顺序在记录统计之后、知识库之前；知识库式首页：书签续读、卷首尾声紧凑条、三列板块卡片与原地展开', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const navTexts = (await page.locator('.nav-item').allTextContents()).map((text) => text.trim());
    expect(navTexts).toEqual([
      '全部笔记',
      COPY.navReview,
      COPY.navWeekly,
      COPY.navRandom,
      COPY.navCognitiveMap,
      COPY.navStats,
      COPY.navLearn,
      '知识库',
    ]);
    await page.getByRole('button', { name: COPY.navLearn, exact: true }).click();
    await expect(page).toHaveURL(/#\/learn$/);
    await expect(page.locator('.tools-overview')).toBeVisible();
    await expect(page.locator('.tools-home-title')).toHaveText(COPY.toolsTitle);
    await expect(page.locator('.tools-home-stats')).toContainText('9 个板块 · 99 个工具 · 已读 0 / 99');
    // 画布页头：唯一墨色主行动是「随机一个」
    await expect(page.locator('.tools-overview .btn-primary')).toHaveCount(1);
    await expect(page.locator('.tools-home-actions .btn-primary')).toHaveText(COPY.toolsRandom);
    // 书签式继续阅读：下一讲与所属板块
    const continueBar = page.locator('.tools-continue');
    await expect(continueBar).toContainText(COPY.toolsContinue);
    await expect(continueBar).toContainText('叙事');
    await expect(continueBar).toContainText('01 基本世界观');
    // 卷首 / 尾声紧凑条
    await expect(page.locator('.tools-group-bookend')).toHaveCount(2);
    await expect(page.locator('.tools-group-bookend').first()).toContainText(COPY.toolsPrefaceTag);
    // 9 个板块卡片 + 卷首尾声 = 11 个分组；默认全部收起
    await expect(page.locator('.tools-group')).toHaveCount(11);
    await expect(page.locator('.tools-group-head')).toHaveCount(9);
    await expect(page.locator('.tools-dir')).not.toContainText('思考的框架');
    await expect(page.locator('.tools-grid.is-grid .tools-card')).toHaveCount(9);
    await expect(page.locator('.tools-row[href="#/learn/038"]')).toHaveCount(0);
    await expect(page.locator('.tools-panel')).toHaveCount(0);
    const learningHead = page.locator('.tools-group-head').filter({
      has: page.locator('.tools-card-name', { hasText: '学习教育' }),
    });
    const worldviewHead = page.locator('.tools-group-head').filter({
      has: page.locator('.tools-card-name', { hasText: '基本世界观' }),
    });

    // 点板块卡片：原地展开该板块讲次与「学习 · 九讲」子类目
    await learningHead.click();
    await expect(learningHead).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.tools-panel')).toHaveCount(1);
    await expect(page.locator('.tools-row[href="#/learn/038"]')).toContainText('认知负荷理论');
    await expect(page.locator('.tools-card-desc').filter({ hasText: '把力气用在对的地方' })).toBeVisible();
    await expect(
      page.locator('.tools-subcat-title').filter({ hasText: COPY.toolsNineTitle }).first(),
    ).toBeVisible();
    await expect(page.locator('.tools-nine-chapter')).toHaveCount(3);
    await expect(page.locator('.tools-nine-chapter .tools-row')).toHaveCount(9);
    // 展开状态写入本机，刷新后保持
    expect(await page.evaluate(() => localStorage.getItem('note.tools.collapsed.v1'))).not.toContain('"learning"');
    await page.reload();
    await expect(page.locator('.tools-overview')).toBeVisible();
    await expect(page.locator('.tools-row[href="#/learn/038"]')).toBeVisible();
    // 再点一次收起，刷新后保持收起
    await learningHead.click();
    await expect(page.locator('.tools-row[href="#/learn/038"]')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('note.tools.collapsed.v1'))).toContain('learning');
    await page.reload();
    await expect(page.locator('.tools-row[href="#/learn/038"]')).toHaveCount(0);

    // 01 基本世界观下内嵌可折叠的「基本世界观 · 地基」子类目
    await worldviewHead.click();
    const foundationToggle = page.locator('.tools-subcat-toggle-btn').filter({ hasText: COPY.foundationTitle });
    await expect(foundationToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.tools-foundation-row')).toHaveCount(6);
    await expect(page.locator('.tools-foundation-row[href="#/learn/diji/001"]')).toContainText('世界靠什么组织？');
    await foundationToggle.click();
    await expect(foundationToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.tools-foundation-row')).toHaveCount(0);
    await foundationToggle.click();
    await expect(page.locator('.tools-foundation-row')).toHaveCount(6);
    // 统计口径提示可展开
    await page.locator('.tools-info-btn').click();
    await expect(page.locator('.tools-info-pop')).toContainText('100 讲');
    await page.keyboard.press('Escape');
    await expect(page.locator('.tools-info-pop')).toHaveCount(0);

    // 网格 / 列表切换：列表模式为单张白纸行并写入本机偏好
    await page.getByRole('button', { name: COPY.toolsViewList }).click();
    await expect(page.locator('.tools-grid.is-list')).toBeVisible();
    await expect(page.locator('.tools-grid.is-list .tools-card')).toHaveCount(9);
    await expect(page.locator('.tools-card-dir')).toHaveCount(1);
    expect(await page.evaluate(() => localStorage.getItem('note.tools.view.v1'))).toBe('list');
    await page.reload();
    await expect(page.locator('.tools-grid.is-list')).toBeVisible();
    await page.getByRole('button', { name: COPY.toolsViewGrid }).click();
    await expect(page.locator('.tools-grid.is-grid')).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('note.tools.view.v1'))).toBe('grid');
    expect(errors).toEqual([]);
  });

  test('首页：网格原地展开不滚走卡片、窄栏标题完整、目录检索命中/空态/清空与全读完续读文案', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/learn';
    });
    await expect(page.locator('.tools-overview')).toBeVisible();
    const growthHead = page.locator('.tools-group-head').filter({ has: page.locator('.tools-card-name', { hasText: '成长战略' }) });

    // 网格模式：面板紧跟被点卡片所在行之后，被点卡片仍在视口内，下一行被面板顺延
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

    // 中宽 800：面板仍原地展开，讲次行改为单列且标题不截断
    await page.setViewportSize({ width: 800, height: 900 });
    await page.waitForTimeout(300);
    const mid = await measure();
    expect(mid.panelTop).toBeGreaterThanOrEqual(mid.cardBottom - 1);
    expect(mid.panelTop - mid.cardBottom).toBeLessThan(40);
    expect(
      await page.evaluate(
        () => [...document.querySelectorAll('.tools-row-name')].filter((el) => el.scrollWidth > el.clientWidth + 1).length,
      ),
    ).toBe(0);

    // 收起后焦点回到被点卡片
    await page.locator('.tools-panel-close').click();
    await expect(page.locator('.tools-panel')).toHaveCount(0);
    await expect(growthHead).toBeFocused();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);

    // 目录检索：命中高亮、空态、Esc 清空、Enter 打开首条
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
    await expect(page.locator('.tools-grid.is-grid .tools-card')).toHaveCount(9);
    await search.fill('杠杆');
    await expect(page.locator('.tools-search-link').first()).toBeVisible();
    await search.press('Escape');
    await expect(search).toHaveValue('');
    await expect(page.locator('.tools-grid.is-grid .tools-card')).toHaveCount(9);
    await search.fill('贝叶斯');
    await search.press('Enter');
    await expect(page).toHaveURL(/#\/learn\/025$/);
    await expect(page.locator('.tools-reader-title')).toContainText('贝叶斯先验');

    // 全部 99 讲已读：续读变「从头再读」、卡片完成态、卷首/尾声已读印记
    await page.evaluate(() => {
      location.hash = '#/learn';
    });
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
    await expect(page.locator('.tools-group-bookend.is-read')).toHaveCount(2);
    expect(errors).toEqual([]);
  });

  test('阅读页：滚动进度线、文末标记已读与顶部同步、返回首页恢复滚动位置', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/learn';
    });
    await expect(page.locator('.tools-overview')).toBeVisible();
    await page.locator('.tools-group-head').filter({ has: page.locator('.tools-card-name', { hasText: '成长战略' }) }).click();
    const row = page.locator('.tools-row[href="#/learn/017"]');
    await row.scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    const beforeY = await page.evaluate(() => window.scrollY);
    await row.click();
    await expect(page).toHaveURL(/#\/learn\/017$/);
    await expect(page.locator('.tools-reader-title')).toHaveText('安全感');
    await expect(page.locator('.learn-back')).toHaveText(COPY.toolsBackHome);

    // 滚动后顶部进度线推进
    await page.evaluate(() => window.scrollTo(0, 1800));
    await page.waitForTimeout(350);
    const scale = await page
      .locator('.tools-reader-progress-fill')
      .evaluate((el) => Number(/scaleX\(([^)]+)\)/.exec(el.style.transform)?.[1] ?? '0'));
    expect(scale).toBeGreaterThan(0.15);
    expect(scale).toBeLessThan(1);

    // 文末「读完了，标记已读」与顶部开关同步
    const endBtn = page.locator('.tools-read-end-btn');
    await endBtn.scrollIntoViewIfNeeded();
    await endBtn.click();
    await expect(endBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.learn-read-toggle')).toHaveAttribute('aria-pressed', 'true');

    // 返回首页：回到打开前滚动位置，原板块面板仍在、对应讲次已读
    await page.locator('.learn-back').click();
    await expect(page).toHaveURL(/#\/learn$/);
    await expect(row).toBeVisible();
    await expect(row).toHaveClass(/is-read/);
    await expect
      .poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - beforeY))
      .toBeLessThanOrEqual(4);
    expect(errors).toEqual([]);
  });

  test('阅读页：正文只留文本（无配图）、上一讲/下一讲、已读进度、桥接与写笔记（思维工具标签）', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '#学习 认知负荷理论说工作记忆很窄，教学要减少外在负荷。');
    await page.evaluate(() => {
      location.hash = '#/learn/038';
    });
    await expect(page.locator('.tools-reader-title')).toHaveText('认知负荷理论');
    await expect(page.locator('.tools-reader-sub')).toHaveText('因为文具多，所以是差生');
    await expect(page.locator('.tools-reader-kicker')).toHaveText('04 学习教育 · 第 38 讲');
    await expect(page.locator('.tools-reader-meta')).toContainText('约');
    // 038 只保留正文：没有配图、没有「问答与留言」与解读尾注
    await expect(page.locator('.tools-reader .docs-image-el')).toHaveCount(0);
    await expect(page.locator('.tools-reader .docs-body')).not.toBeEmpty();
    await expect(page.locator('.tools-reader .docs-body')).not.toContainText('问答与留言');
    await expect(page.locator('.tools-reader .docs-body')).not.toContainText('读者留言');

    const readToggle = page.locator('.learn-read-toggle');
    await readToggle.click();
    await expect(readToggle).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => localStorage.getItem('note.learn.progress'))).toContain('038');

    // 桥接：命中的用户笔记
    const bridgeItem = page.locator('.learn-bridge-item').first();
    await expect(bridgeItem).toContainText('认知负荷理论说工作记忆很窄');
    await expect(bridgeItem.locator('.learn-mark').first()).toBeVisible();

    // 写一条笔记：自动带 #思维工具/学习教育 标签
    await page.locator('.learn-write-input').fill('教孩子时先清掉桌面的干扰，把带宽留给思考。');
    await expect(page.locator('.learn-write-hint')).toContainText('#思维工具/学习教育');
    await page.locator('.learn-write button[type="submit"]').click();
    await expect(page.locator('.learn-write-status')).toContainText(COPY.learnWriteDone);
    await page.locator('.learn-write-status button').click();
    await expect(page).toHaveURL(/#\/$/);
    const card = page.locator('.memo-item', { hasText: '教孩子时先清掉桌面的干扰' });
    await expect(card).toHaveCount(1);
    await expect(card).toContainText('#思维工具/学习教育');

    // 上一讲 / 下一讲
    await page.evaluate(() => {
      location.hash = '#/learn/001';
    });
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
    await page.evaluate(() => {
      location.hash = '#/learn/001';
    });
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

  test('基本世界观 · 地基：子类目入口、地基页六块基石可展开、托举映射与回原文，六讲只留正文', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await page.getByRole('button', { name: COPY.navLearn, exact: true }).click();
    await expect(page).toHaveURL(/#\/learn$/);

    // 点开 01 板块卡片后，从内嵌子类目的「打开地基图」进入地基页
    await page.locator('.tools-group-head').filter({ has: page.locator('.tools-card-name', { hasText: '基本世界观' }) }).click();
    const foundationSubcat = page.locator('.tools-subcat').filter({ has: page.locator('.tools-foundation-row') });
    await foundationSubcat.getByRole('button', { name: COPY.foundationOpen }).click();
    await expect(page).toHaveURL(/#\/learn\/diji$/);
    await expect(page.locator('.fd-title')).toHaveText(COPY.foundationTitle);
    await expect(page.locator('.fd-slab-btn')).toHaveCount(6);
    await expect(page.locator('.fd-stone-body')).toHaveCount(0);

    // 点第一块基石（叙事）：展开三段深度解读、旧默认/读偏/怎么用、自检一问与 4 个托举板块
    await page.locator('.fd-slab-btn').first().click();
    await expect(page.locator('.fd-stone-body')).toHaveCount(1);
    await expect(page.locator('#fd-stone-001 .fd-reading p')).toHaveCount(3);
    await expect(page.locator('#fd-stone-001 .fd-fact')).toHaveCount(3);
    await expect(page.locator('#fd-stone-001 .fd-ask-text')).toContainText('目标函数');
    await expect(page.locator('#fd-stone-001 .fd-support')).toHaveCount(4);

    // 六块地基托起 02–09 八个板块；地基自检六问
    await expect(page.locator('.fd-map-row')).toHaveCount(8);
    await expect(page.locator('.fd-q')).toHaveCount(6);

    // 点托举映射里的「约束」chip，展开 004 的深度解读
    await page.locator('.fd-map-row').filter({ hasText: '决策判断' }).locator('.fd-chip', { hasText: '约束' }).click();
    await expect(page.locator('#fd-stone-004 .fd-reading p')).toHaveCount(3);

    // 深链定位：直接进 #/learn/diji/006，「内核」默认展开；点「去读原文」进入 006
    await page.evaluate(() => {
      location.hash = '#/learn/diji/006';
    });
    await expect(page.locator('#fd-stone-006 .fd-stone-body')).toBeVisible();
    await expect(page.locator('#fd-stone-006 .fd-stone-name')).toHaveText('内核');
    await page.locator('#fd-stone-006 .fd-stone-actions button').click();
    await expect(page).toHaveURL(/#\/learn\/006$/);
    await expect(page.locator('.tools-reader-title')).toHaveText('内核');

    // 各讲只留正文：没有配图、没有「问答与留言」与解读尾注
    await expect(page.locator('.tools-reader .docs-image-el')).toHaveCount(0);
    await expect(page.locator('.tools-reader .docs-body')).not.toContainText('问答与留言');
    await expect(page.locator('.tools-reader .docs-body')).not.toContainText('核心洞见');
    // 从地基进入：返回文案为「返回地基」，读后回原地基定位并显示已读印记
    await expect(page.locator('.learn-back')).toHaveText(COPY.toolsBackFoundation);
    await page.locator('.learn-read-toggle').click();
    await page.locator('.learn-back').click();
    await expect(page).toHaveURL(/#\/learn\/diji\/006$/);
    await expect(page.locator('.fd-title')).toHaveText(COPY.foundationTitle);
    await expect(page.locator('#fd-stone-006 .fd-read-mark')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('板块脉络 02/03：内嵌折叠行、骨架与按层折叠读法、地基/板块接线、自检，深链回原文且各讲只留正文', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await page.getByRole('button', { name: COPY.navLearn, exact: true }).click();
    await expect(page).toHaveURL(/#\/learn$/);

    // 点开 02 成长战略卡片：内嵌可折叠的「板块脉络」行（默认收起），同一行只出现一次词与一次说明
    await page.locator('.tools-group-head').filter({ has: page.locator('.tools-card-name', { hasText: '成长战略' }) }).click();
    const deepToggle = page.locator('.tools-subcat-toggle-btn').filter({ hasText: '板块脉络' });
    await expect(deepToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(deepToggle).toContainText('把各讲接成一张图');
    await expect(deepToggle).not.toContainText('成长战略');
    await expect(page.locator('.sa-subcat-row')).toHaveCount(0);
    const growthGo = page.locator('.tools-subcat-go').filter({ hasText: COPY.sectionDeepOpen });
    await expect(growthGo).toHaveAttribute('href', '#/learn/deep/growth');
    await deepToggle.click();
    await expect(deepToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.sa-subcat-row')).toHaveCount(15);
    await expect(page.locator('.sa-subcat-row[href="#/learn/deep/growth/017"]')).toContainText('情绪底座');
    await expect(page.locator('.tools-subcat button')).toHaveCount(0);

    // 折叠行右侧「看脉络 →」直达脉络页：眉标 · 板块脉络、骨架四层 + 15 讲芯片，默认全部收起
    await growthGo.click();
    await expect(page).toHaveURL(/#\/learn\/deep\/growth$/);
    await expect(page.locator('.fd-kicker')).toHaveText('02 成长战略 · 脉络');
    await expect(page.locator('.fd-title')).toContainText('成长战略：');
    await expect(page.locator('.sa-layer')).toHaveCount(4);
    await expect(page.locator('.sa-chip')).toHaveCount(15);
    await expect(page.locator('.fd-stone-body')).toHaveCount(0);

    // 点骨架里的一格：展开那一讲的两段读法、容易读偏 / 怎么用、自检一问与「去读原文」
    await page.locator('.sa-chip').first().click();
    await expect(page.locator('.fd-stone-body')).toHaveCount(1);
    await expect(page.locator('#sa-card-017 .fd-reading p')).toHaveCount(2);
    await expect(page.locator('#sa-card-017 .fd-fact')).toHaveCount(2);
    await expect(page.locator('#sa-card-017 .fd-ask-text')).toContainText('没安全感');
    await page.locator('#sa-card-017 .fd-stone-actions button').click();
    await expect(page).toHaveURL(/#\/learn\/017$/);
    await expect(page.locator('.tools-reader-title')).toHaveText('安全感');
    await expect(page.locator('.tools-reader .docs-image-el')).toHaveCount(0);
    await expect(page.locator('.tools-reader .docs-body')).not.toContainText('问答与留言');
    // 从脉络页进入：返回文案为「返回板块脉络」，读后回原脉络定位并显示已读印记
    await expect(page.locator('.learn-back')).toHaveText(COPY.toolsBackAtlas);
    await page.locator('.learn-read-toggle').click();
    await page.locator('.learn-back').click();
    await expect(page).toHaveURL(/#\/learn\/deep\/growth\/017$/);
    await expect(page.locator('#sa-card-017 .fd-read-mark')).toBeVisible();

    // 深链定位：直接进 #/learn/deep/decision/028，「非遍历性」默认展开，去读原文进入 028
    await page.evaluate(() => {
      location.hash = '#/learn/deep/decision/028';
    });
    await expect(page.locator('.fd-stone-body')).toHaveCount(1);
    await expect(page.locator('#sa-card-028 .fd-stone-name')).toHaveText('非遍历性');
    await expect(page.locator('#sa-card-028 .fd-fact').last()).toContainText('回不来');
    await page.locator('#sa-card-028 .fd-stone-actions button').click();
    await expect(page).toHaveURL(/#\/learn\/028$/);
    await expect(page.locator('.tools-reader-title')).toHaveText('非遍历性');
    await expect(page.locator('.tools-reader .docs-image-el')).toHaveCount(0);

    // 接线：踩在 4 块地基上、接 3 个板块；点地基 chip 进地基页定位 006，点板块 chip 进决策判断脉络
    await page.evaluate(() => {
      location.hash = '#/learn/deep/growth';
    });
    await expect(page.locator('.fd-title')).toContainText('成长战略：');
    await expect(page.locator('.sa-wire-row')).toHaveCount(7);
    await page.locator('.sa-wire-row .fd-chip', { hasText: '006 内核' }).click();
    await expect(page).toHaveURL(/#\/learn\/diji\/006$/);
    await expect(page.locator('.fd-title')).toHaveText(COPY.foundationTitle);
    await page.evaluate(() => {
      location.hash = '#/learn/deep/growth';
    });
    await expect(page.locator('.fd-title')).toContainText('成长战略：');
    await page.locator('.sa-wire-row .fd-chip', { hasText: '决策判断 · 脉络' }).click();
    await expect(page).toHaveURL(/#\/learn\/deep\/decision$/);
    await expect(page.locator('.fd-title')).toContainText('决策判断：');

    // 板块自检 6 问：点一行展开对应那一讲
    await expect(page.locator('.fd-q')).toHaveCount(6);
    await page.locator('.fd-q').first().click();
    await expect(page.locator('#sa-card-022 .fd-stone-body')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('板块脉络 04–06：学习教育 / 赚钱逻辑 / 参与者折叠行、骨架与读法、接线与自检，深链回原文且各讲只留正文', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await page.getByRole('button', { name: COPY.navLearn, exact: true }).click();
    await expect(page).toHaveURL(/#\/learn$/);

    // 点开 04 学习教育卡片：内嵌可折叠的「板块脉络」行（默认收起，展开 10 行）
    await page.locator('.tools-group-head').filter({ has: page.locator('.tools-card-name', { hasText: '学习教育' }) }).click();
    const learningToggle = page.locator('.tools-subcat-toggle-btn').filter({ hasText: '板块脉络' });
    await expect(learningToggle).toHaveAttribute('aria-expanded', 'false');
    await learningToggle.click();
    await expect(learningToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.sa-subcat-row[href="#/learn/deep/learning/038"]')).toContainText('认知负荷理论');
    await expect(page.locator('.sa-subcat-row[href^="#/learn/deep/learning/"]')).toHaveCount(10);
    await page.locator('.tools-subcat-go').filter({ hasText: COPY.sectionDeepOpen }).click();
    await expect(page).toHaveURL(/#\/learn\/deep\/learning$/);
    await expect(page.locator('.fd-kicker')).toHaveText('04 学习教育 · 脉络');
    await expect(page.locator('.fd-title')).toContainText('学习教育：');
    await expect(page.locator('.sa-layer')).toHaveCount(4);
    await expect(page.locator('.sa-chip')).toHaveCount(10);
    await expect(page.locator('.fd-stone-body')).toHaveCount(0);
    await page.locator('.sa-chip').first().click();
    await expect(page.locator('#sa-card-038 .fd-reading p')).toHaveCount(2);
    await expect(page.locator('#sa-card-038 .fd-fact').first()).toContainText('外在负荷');
    await page.locator('#sa-card-038 .fd-stone-actions button').click();
    await expect(page).toHaveURL(/#\/learn\/038$/);
    await expect(page.locator('.tools-reader-title')).toHaveText('认知负荷理论');
    await expect(page.locator('.tools-reader .docs-image-el')).toHaveCount(0);
    await expect(page.locator('.tools-reader .docs-body')).not.toContainText('问答与留言');

    // 05 赚钱逻辑：深链 050「商业杠杆」默认展开并去读原文
    await page.evaluate(() => {
      location.hash = '#/learn/deep/money/050';
    });
    await expect(page.locator('.fd-title')).toContainText('赚钱逻辑：');
    await expect(page.locator('#sa-card-050 .fd-stone-name')).toHaveText('商业杠杆');
    await expect(page.locator('#sa-card-050 .fd-reading p')).toHaveCount(2);
    await page.locator('#sa-card-050 .fd-stone-actions button').click();
    await expect(page).toHaveURL(/#\/learn\/050$/);
    await expect(page.locator('.tools-reader-title')).toContainText('商业杠杆');
    await expect(page.locator('.tools-reader .docs-image-el')).toHaveCount(0);

    // 06 参与者：14 讲、4 层骨架；接线 chip 显示中文板块名；自检 6 问点开定位 058
    await page.evaluate(() => {
      location.hash = '#/learn/deep/society/064';
    });
    await expect(page.locator('.fd-title')).toContainText('参与者：');
    await expect(page.locator('.sa-chip')).toHaveCount(14);
    await expect(page.locator('.sa-wire-row')).toHaveCount(5);
    await expect(page.locator('.sa-wire-row .fd-chip', { hasText: '赚钱逻辑 · 脉络' })).toBeVisible();
    await expect(page.locator('#sa-card-064 .fd-stone-name')).toHaveText('软预算约束');
    await page.locator('#sa-card-064 .fd-stone-actions button').click();
    await expect(page).toHaveURL(/#\/learn\/064$/);
    await expect(page.locator('.tools-reader-title')).toContainText('软预算约束');
    await expect(page.locator('.tools-reader .docs-body')).not.toContainText('问答与留言');
    await page.evaluate(() => {
      location.hash = '#/learn/deep/society';
    });
    await expect(page.locator('.fd-q')).toHaveCount(6);
    await page.locator('.fd-q').first().click();
    await expect(page.locator('#sa-card-058 .fd-stone-body')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('板块脉络 07–09：领导者 / 演化者 / 高观点与八大脉络齐活，深链回原文、板块互接显示中文名', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await page.getByRole('button', { name: COPY.navLearn, exact: true }).click();
    await expect(page).toHaveURL(/#\/learn$/);

    // 首页 02–09 八个板块点开后各有一行默认收起的「板块脉络」，右侧「看脉络 →」直达该板块脉络页
    for (const [section, sectionId] of [
      ['成长战略', 'growth'],
      ['决策判断', 'decision'],
      ['学习教育', 'learning'],
      ['赚钱逻辑', 'money'],
      ['参与者', 'society'],
      ['领导者', 'leader'],
      ['演化者', 'evolution'],
      ['高观点', 'meta'],
    ]) {
      await page.locator('.tools-group-head').filter({ has: page.locator('.tools-card-name', { hasText: section }) }).click();
      const toggle = page.locator('.tools-subcat-toggle-btn').filter({ hasText: '板块脉络' });
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(toggle).toContainText('把各讲接成一张图');
      await expect(page.locator('.tools-subcat-go')).toHaveAttribute('href', `#/learn/deep/${sectionId}`);
    }

    // 07 领导者：10 讲、四层骨架；深链 077「指挥官意图」默认展开并去读原文
    await page.evaluate(() => {
      location.hash = '#/learn/deep/leader/077';
    });
    await expect(page.locator('.fd-title')).toContainText('领导者：');
    await expect(page.locator('.fd-kicker')).toHaveText('07 领导者 · 脉络');
    await expect(page.locator('.sa-layer')).toHaveCount(4);
    await expect(page.locator('.sa-chip')).toHaveCount(10);
    await expect(page.locator('#sa-card-077 .fd-stone-name')).toHaveText('指挥官意图');
    await expect(page.locator('#sa-card-077 .fd-reading p')).toHaveCount(2);
    await page.locator('#sa-card-077 .fd-stone-actions button').click();
    await expect(page).toHaveURL(/#\/learn\/077$/);
    await expect(page.locator('.tools-reader-title')).toContainText('指挥官意图');
    await expect(page.locator('.tools-reader .docs-image-el')).toHaveCount(0);
    await expect(page.locator('.tools-reader .docs-body')).not.toContainText('问答与留言');

    // 08 演化者：8 讲、三层骨架；眉标与引文署名都叫「脉络」；深链 084「邻近可能」回原文
    await page.evaluate(() => {
      location.hash = '#/learn/deep/evolution/084';
    });
    await expect(page.locator('.fd-title')).toContainText('演化者：');
    await expect(page.locator('.fd-kicker')).toHaveText('08 演化者 · 脉络');
    await expect(page.locator('.fd-quote cite')).toHaveText('——08 演化者 · 脉络');
    await expect(page.locator('.sa-reading')).toHaveAttribute('aria-label', '按层读法');
    await expect(page.locator('.sa-layer')).toHaveCount(3);
    await expect(page.locator('.sa-chip')).toHaveCount(8);
    await expect(page.locator('#sa-card-084 .fd-stone-name')).toHaveText('邻近可能');
    await page.locator('#sa-card-084 .fd-stone-actions button').click();
    await expect(page).toHaveURL(/#\/learn\/084$/);
    await expect(page.locator('.tools-reader-title')).toContainText('邻近可能');

    // 09 高观点：10 讲；深链 097「内部优化器」回原文；接线 chip 显示中文板块名；自检点开定位 090
    await page.evaluate(() => {
      location.hash = '#/learn/deep/meta/097';
    });
    await expect(page.locator('.fd-title')).toContainText('高观点：');
    await expect(page.locator('.sa-chip')).toHaveCount(10);
    await expect(page.locator('.sa-wire-row .fd-chip', { hasText: '学习教育 · 脉络' })).toBeVisible();
    await expect(page.locator('#sa-card-097 .fd-stone-name')).toHaveText('内部优化器');
    await page.locator('#sa-card-097 .fd-stone-actions button').click();
    await expect(page).toHaveURL(/#\/learn\/097$/);
    await expect(page.locator('.tools-reader-title')).toContainText('内部优化器');
    await expect(page.locator('.tools-reader .docs-image-el')).toHaveCount(0);
    await page.evaluate(() => {
      location.hash = '#/learn/deep/meta';
    });
    await expect(page.locator('.fd-q')).toHaveCount(6);
    await page.locator('.fd-q').first().click();
    await expect(page.locator('#sa-card-090 .fd-stone-body')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('思维工具首页、阅读页、地基页、板块脉络与九讲地图没有 serious / critical 无障碍违规（含深色）', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await page.evaluate(() => {
      location.hash = '#/learn';
    });
    await expect(page.locator('.tools-overview')).toBeVisible();
    await page.waitForTimeout(300);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    // 搜索结果态再检查一次
    await page.locator('.tools-search-input').fill('贝叶斯');
    await expect(page.locator('.tools-search-link')).toHaveCount(1);
    await page.waitForTimeout(200);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    await page.locator('.tools-search-input').fill('');

    // 展开一个板块面板后再检查一次
    await page.locator('.tools-group-head').filter({ has: page.locator('.tools-card-name', { hasText: '基本世界观' }) }).click();
    await expect(page.locator('.tools-panel')).toBeVisible();
    await page.waitForTimeout(200);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    await page.evaluate(() => {
      location.hash = '#/learn/038';
    });
    await expect(page.locator('.tools-reader-title')).toHaveText('认知负荷理论');
    await page.waitForTimeout(400);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    await page.evaluate(() => {
      location.hash = '#/learn/diji';
    });
    await expect(page.locator('.fd-title')).toBeVisible();
    await page.locator('.fd-slab-btn').first().click();
    await expect(page.locator('.fd-stone-body')).toHaveCount(1);
    await page.waitForTimeout(300);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    await page.evaluate(() => {
      location.hash = '#/learn/deep/growth/009';
    });
    await expect(page.locator('#sa-card-009 .fd-stone-body')).toBeVisible();
    await page.waitForTimeout(300);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    await page.evaluate(() => localStorage.setItem('note.theme', 'dark'));
    await page.evaluate(() => {
      location.hash = '#/learn';
    });
    await page.reload();
    await expect(page.locator('.tools-overview')).toBeVisible();
    await page.waitForTimeout(300);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    await page.evaluate(() => {
      location.hash = '#/learn/diji';
    });
    await expect(page.locator('.fd-title')).toBeVisible();
    await page.locator('.fd-slab-btn').first().click();
    await expect(page.locator('.fd-stone-body')).toHaveCount(1);
    await page.waitForTimeout(300);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    // 板块脉络页（深色主题下，展开一讲；02 与 06 各检查一次）
    await page.evaluate(() => {
      location.hash = '#/learn/deep/growth/009';
    });
    await expect(page.locator('#sa-card-009 .fd-stone-body')).toBeVisible();
    await page.waitForTimeout(300);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    await page.evaluate(() => {
      location.hash = '#/learn/deep/society/064';
    });
    await expect(page.locator('#sa-card-064 .fd-stone-body')).toBeVisible();
    await page.waitForTimeout(300);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    await page.evaluate(() => {
      location.hash = '#/learn/deep/meta/097';
    });
    await expect(page.locator('#sa-card-097 .fd-stone-body')).toBeVisible();
    await page.waitForTimeout(300);
    expect((await seriousViolations(page)).map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    expect(errors).toEqual([]);
  });
});