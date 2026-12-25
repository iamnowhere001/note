import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { trackErrors, waitReady } from './helpers.ts';

async function openMobileOverview(page: Page): Promise<void> {
  await page.getByRole('button', { name: COPY.navOpen }).click();
  await page.getByRole('button', { name: '知识库', exact: true }).click();
  await expect(page).toHaveURL(/#\/docs$/);
}

async function scanRestingA11y(page: Page) {
  // 视图切换 220ms 淡入未结束时会改变祖先 opacity，需先量静止态色值（tokens.test.ts 另守色板对比度）
  await page.addStyleTag({ content: '*, *::before, *::after { animation: none !important; transition: none !important; }' });
  return new AxeBuilder({ page }).analyze();
}

async function openOverview(page: Page): Promise<void> {
  await page.getByRole('button', { name: '知识库', exact: true }).click();
  await expect(page).toHaveURL(/#\/docs$/);
}

async function backOverview(page: Page): Promise<void> {
  // 窄屏（≤1023px）目录是抽屉：等「打开文档树」按钮随知识库页渲染出来再点；桌面端直接等「返回」按钮。
  // 不能只用瞬时 isVisible 判断——路由先变、React 后渲染时会把抽屉按钮误判为不可见，随后点被 translateX 移出的「返回」会一直等待而超时。
  const narrow = (page.viewportSize()?.width ?? 1440) <= 1023;
  const back = page.getByRole('button', { name: DOCS_COPY.docsBackToOverview });
  if (narrow) {
    const openTree = page.getByRole('button', { name: DOCS_COPY.docsOpenTree });
    await openTree.waitFor({ state: 'visible' });
    await openTree.click();
  }
  await back.click();
  await expect(page).toHaveURL(/#\/docs$/);
}

async function createKb(page: Page, title: string, description = '', icon?: string): Promise<void> {
  await page.getByRole('button', { name: DOCS_COPY.docsNewKb }).click();
  const dialog = page.getByRole('dialog');
  if (icon) await dialog.getByRole('button', { name: icon, exact: true }).click();
  await dialog.getByLabel(DOCS_COPY.docsKbNameLabel).fill(title);
  if (description) await dialog.getByLabel(DOCS_COPY.docsKbDescLabel).fill(description);
  await dialog.getByRole('button', { name: DOCS_COPY.docsCreate }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
}

async function writeDoc(page: Page, title: string): Promise<void> {
  await page.locator('.docs-rail-new').click();
  await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsNewDoc }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
  await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
  await expect(page.locator('[data-docs-editor]')).toBeVisible();
  await page.locator('.docs-editor-title').fill(title);
  await page.getByRole('button', { name: DOCS_COPY.docsSourceMode, exact: true }).click();
  await page.locator('.cm-content').click();
  await page.keyboard.insertText(`# ${title}\n\n把长期的问题写下来，再慢慢回答。`);
  await page.waitForTimeout(700);
  await page.keyboard.press('Meta+Enter');
  await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
}

test.describe('知识库总览体验重构（M91-01）', () => {
  test('空态唯一主行动、书签续读、最近文档线索、图标视图切换与键盘菜单契约', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await openOverview(page);

    // 空态只保留一个新建入口，去掉自我解释型副标题
    await expect(page.locator('.docs-overview-sub')).toHaveCount(0);
    await expect(page.getByRole('button', { name: DOCS_COPY.docsNewKb })).toHaveCount(1);
    await expect(page.locator('.docs-empty')).toBeVisible();

    await createKb(page, '增援未来', '给未来的自己更多选择', '📈');
    await writeDoc(page, '生活黑客：系统化生存及其反对者');
    await backOverview(page);

    await createKb(page, '日记', '555');
    await backOverview(page);

    await createKb(page, '产品手册');
    await writeDoc(page, '产品原则与判断');
    await backOverview(page);

    // 卡片最近文档线索、空库下一步提示、相对时间与无否定冗余
    const growCard = page.locator('.docs-kb-card', { hasText: '增援未来' });
    await expect(growCard.locator('.docs-kb-card-latest')).toContainText('生活黑客：系统化生存及其反对者');
    await expect(growCard.locator('.docs-kb-card-time')).not.toBeEmpty();
    const emptyKbCard = page.locator('.docs-kb-card', { hasText: '日记' });
    await expect(emptyKbCard).toContainText('555');
    await expect(emptyKbCard).toContainText(DOCS_COPY.docsKbFirstDocHint);
    await expect(page.locator('.docs-kb-grid')).not.toContainText('还没有更新');

    // 置顶后常用区与卡片角标并存，视图切换为带可访问名的图标按钮
    await growCard.hover();
    await growCard.getByRole('button', { name: DOCS_COPY.docsMenuLabel('增援未来') }).click();
    await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsPin, exact: true }).click();
    await expect(page.locator('#docs-pinned-strip .docs-kb-strip-item')).toHaveCount(1);
    await expect(growCard.locator('.docs-kb-badge')).toHaveText(DOCS_COPY.docsPinnedBadge);
    await expect(page.locator('.docs-section-count')).toHaveText('3');

    // 1440 网格为 3 列等宽，且单卡不因库少拉满整行
    const columns = await page.locator('.docs-kb-grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    expect(columns).toBe(3);

    // 书签式续读不是药丸标签，点击回到目标文档
    const cont = page.locator('.docs-continue');
    await expect(cont).toBeVisible();
    await expect(cont).toContainText(DOCS_COPY.docsKbContinueReadingLabel);
    await expect(cont).toContainText('产品原则与判断');
    await expect(cont).toContainText('产品手册');
    const contBox = await cont.boundingBox();
    expect(contBox && contBox.height).toBeGreaterThan(52);
    expect(await cont.evaluate((el) => getComputedStyle(el).borderLeftWidth)).toBe('2px');

    const viewToggle = page.getByRole('group', { name: DOCS_COPY.docsViewToggleLabel });
    const listBtn = viewToggle.getByRole('button', { name: DOCS_COPY.docsViewList });
    const gridBtn = viewToggle.getByRole('button', { name: DOCS_COPY.docsViewGrid });
    await listBtn.click();
    await expect(listBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.docs-kb-grid.is-list')).toBeVisible();
    await page.reload();
    await expect(page.locator('.docs-kb-grid.is-list')).toBeVisible();
    await expect(page.getByRole('button', { name: DOCS_COPY.docsViewList })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: DOCS_COPY.docsViewGrid }).click();
    await expect(gridBtn).toHaveAttribute('aria-pressed', 'true');

    // 常用折叠精简文案与刷新保持
    await page.getByRole('button', { name: DOCS_COPY.docsKbPinnedToggle(false) }).click();
    await expect(page.locator('#docs-pinned-strip')).toBeHidden();
    await page.reload();
    await expect(page.getByRole('button', { name: DOCS_COPY.docsKbPinnedToggle(true) })).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('button', { name: DOCS_COPY.docsKbPinnedToggle(true) }).click();

    // 键盘聚焦即显「…」，删除内联确认默认焦点取消且支持 Esc
    const manualMenu = page.getByRole('button', { name: DOCS_COPY.docsMenuLabel('产品手册') });
    await manualMenu.focus();
    await expect(page.locator('.docs-kb-card', { hasText: '产品手册' }).locator('> .docs-menu-wrap')).toHaveCSS('opacity', '1');
    await manualMenu.click();
    await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsDelete, exact: true }).click();
    await expect(page.locator('.docs-inline-confirm').getByRole('button', { name: DOCS_COPY.docsCancel })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('.docs-inline-confirm')).toHaveCount(0);

    await cont.click();
    await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
    await expect(page.locator('.docs-paper')).toContainText('产品原则与判断');
    await backOverview(page);

    const a11y = await scanRestingA11y(page);
    const serious = a11y.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('1080 / 768 / 390 与深色、触屏、reduced-motion 下无横向溢出且操作可达', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1080, height: 800 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const errors = trackErrors(page);
    await waitReady(page);
    await openOverview(page);
    await createKb(page, '长期写作', '持续积累的产品与工程笔记');
    await writeDoc(page, '第一章：问题比答案更重要');
    await backOverview(page);
    await createKb(page, '空白实验室');
    await backOverview(page);

    // reduced-motion 下去掉卡片位移动效（全局守卫降为 0.01ms 且 hover 不位移）
    const card = page.locator('.docs-kb-card').first();
    const duration = await card.evaluate((el) => Number.parseFloat(getComputedStyle(el).transitionDuration));
    expect(duration).toBeLessThan(0.001);
    await card.hover();
    expect(await card.evaluate((el) => getComputedStyle(el).transform)).toBe('none');

    for (const width of [1080, 768]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    }

    await page.emulateMedia({ colorScheme: 'dark' });
    await page.evaluate(() => localStorage.setItem('note.theme', 'dark'));
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('.docs-continue')).toBeVisible();
    const darkA11y = await scanRestingA11y(page);
    expect(darkA11y.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await expect(page.locator('.docs-kb-card').first()).toBeVisible();
    const overflow390 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow390).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
    await ctx.close();

    // 独立触屏上下文：卡片菜单不靠 hover 也可直接点击
    const touchCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const tp = await touchCtx.newPage();
    await waitReady(tp);
    await openMobileOverview(tp);
    await expect(tp.locator('.sidebar')).toHaveAttribute('inert', '');
    await createKb(tp, '触屏知识库', '验证菜单常显');
    await backOverview(tp);
    await expect(tp.locator('.docs-kb-card > .docs-menu-wrap').first()).toHaveCSS('opacity', '1');
    await tp.locator('.docs-kb-card > .docs-menu-wrap button').first().tap();
    await expect(tp.getByRole('menu')).toBeVisible();
    expect(await tp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await touchCtx.close();
  });
});
