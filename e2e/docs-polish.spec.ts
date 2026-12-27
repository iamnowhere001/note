import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { trackErrors, waitReady } from './helpers.ts';

async function createKb(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: '知识库', exact: true }).click();
  await expect(page).toHaveURL(/#\/docs$/);
  await page.getByRole('button', { name: DOCS_COPY.docsNewKb }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(DOCS_COPY.docsKbNameLabel).fill(title);
  await dialog.getByRole('button', { name: DOCS_COPY.docsCreate }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
}

async function newRootDoc(page: Page): Promise<void> {
  await page.locator('.docs-rail-new').click();
  await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsNewDoc }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
}

async function writeDoc(page: Page, title: string, markdown: string): Promise<void> {
  await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
  await expect(page.locator('[data-docs-editor]')).toBeVisible();
  await page.locator('.docs-editor-title').fill(title);
  await page.getByRole('button', { name: DOCS_COPY.docsSourceMode, exact: true }).click();
  const cm = page.locator('.cm-content');
  await cm.click();
  await page.keyboard.insertText(markdown);
  await page.waitForTimeout(700);
  await page.keyboard.press('Meta+Enter');
  await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
}

function paragraphs(prefix: string, n: number): string {
  return Array.from({ length: n }, (_, i) => `${prefix}第 ${i + 1} 段：把页面撑长，用来验证阅读位置与回到顶部。`).join('\n\n');
}

test.describe('知识库细节打磨（M75-01）', () => {
  test('嵌套大纲按标题深度成树（含四级标题）且父级可折叠、不叠序号，滚动一屏后出现回到顶部，编辑空正文显示占位', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await createKb(page, '大纲库');
    await newRootDoc(page);

    const markdown = [
      '## 第一节',
      '',
      paragraphs('一节', 16),
      '',
      '## 第二节',
      '',
      '### 小节',
      '',
      '#### 小节细目',
      '',
      paragraphs('二节', 16),
      '',
      '## 第三节',
      '',
      paragraphs('三节', 16),
    ].join('\n');
    await writeDoc(page, '长文', markdown);
    await expect(page.locator('.docs-paper')).toContainText('第一节');

    // 语雀式嵌套大纲：首层 3 项，第二节下挂小节，小节下挂四级标题小节细目，不叠自动序号
    const items = page.locator('.docs-outline-item');
    const outline = page.locator('.docs-outline');
    await expect(items).toHaveCount(5);
    await expect(outline.getByRole('link', { name: '小节', exact: true })).toBeVisible();
    await expect(outline.getByRole('link', { name: '小节细目', exact: true })).toBeVisible();
    await expect(page.locator('.docs-outline-children .docs-outline-children .docs-outline-item')).toContainText('小节细目');
    const noCounter = await items.first().locator('.docs-outline-row > a').evaluate((el) => getComputedStyle(el, '::before').content);
    expect(noCounter).toBe('none');
    await expect(page.locator('.docs-outline-item[data-has-children="true"]')).toHaveCount(2);

    // 层级缩进可见：子级文字相对父级文字右移，根级叶子与根级父级文字左缘对齐
    const xOf = async (name: string) => {
      const box = await outline.getByRole('link', { name, exact: true }).boundingBox();
      if (!box) throw new Error(`大纲链接不可见：${name}`);
      return box.x;
    };
    const [xRootParent, xRootLeaf, xChild, xGrandchild] = await Promise.all([xOf('第二节'), xOf('第一节'), xOf('小节'), xOf('小节细目')]);
    expect(Math.abs(xRootLeaf - xRootParent)).toBeLessThanOrEqual(2);
    expect(xChild - xRootParent).toBeGreaterThan(8);
    expect(xGrandchild - xChild).toBeGreaterThan(8);

    // 父级折叠：子项收起、展开后恢复
    const groupToggle = page.getByRole('button', { name: DOCS_COPY.outlineGroupCollapse('第二节') });
    await expect(groupToggle).toHaveAttribute('aria-expanded', 'true');
    await groupToggle.click();
    await expect(items).toHaveCount(3);
    await expect(outline.getByText('小节', { exact: true })).toHaveCount(0);
    await expect(outline.getByText('小节细目', { exact: true })).toHaveCount(0);
    const reopen = page.getByRole('button', { name: DOCS_COPY.outlineGroupExpand('第二节') });
    await expect(reopen).toHaveAttribute('aria-expanded', 'false');
    await reopen.click();
    await expect(items).toHaveCount(5);
    await expect(page.getByRole('button', { name: DOCS_COPY.outlineGroupCollapse('第二节') })).toHaveAttribute('aria-expanded', 'true');

    // 头部「全部折叠 / 全部展开」：全部折叠只剩首层三项，再点恢复全部层级
    await outline.getByRole('button', { name: DOCS_COPY.docsCollapseAll }).click();
    await expect(items).toHaveCount(3);
    await outline.getByRole('button', { name: DOCS_COPY.docsExpandAll }).click();
    await expect(items).toHaveCount(5);

    // 未滚动一屏不出现回到顶部；滚动后出现并可回顶（与全站共享的纸片圆钮 .back-top 一致）
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page.locator('.back-top')).toHaveCount(0);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const backTop = page.getByRole('button', { name: COPY.backTop });
    await expect(backTop).toBeVisible();
    await backTop.click();
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY)), { timeout: 4000 }).toBeLessThan(5);
    await expect(page.locator('.back-top')).toHaveCount(0);

    // 折叠按钮为箭头图标且 aria-expanded 同步
    const toggle = page.getByRole('button', { name: DOCS_COPY.outlineCollapse });
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await toggle.click();
    await expect(page.getByRole('button', { name: DOCS_COPY.outlineExpand })).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.docs-outline-item')).toHaveCount(0);

    // 编辑态空正文占位提示：输入后消失
    await newRootDoc(page);
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    const placeholder = page.locator('.docs-editor-placeholder');
    await expect(placeholder).toHaveText(DOCS_COPY.docsEditorPlaceholder);
    await page.locator('.ProseMirror').click();
    await page.keyboard.type('正文');
    await expect(placeholder).toHaveCount(0);
    await page.waitForTimeout(700);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('继续阅读入口、阅读位置恢复、内容变化回顶与删除后隐藏', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await createKb(page, '续读库');
    await page.getByRole('button', { name: DOCS_COPY.docsBackToOverview }).click();
    await expect(page).toHaveURL(/#\/docs$/);

    // 总览视图切换收进小节头且 aria-label 为「视图切换」
    const viewToggle = page.getByRole('group', { name: DOCS_COPY.docsViewToggleLabel });
    await expect(viewToggle).toBeVisible();
    await viewToggle.getByRole('button', { name: DOCS_COPY.docsViewList }).click();
    await expect(viewToggle.getByRole('button', { name: DOCS_COPY.docsViewList })).toHaveAttribute('aria-pressed', 'true');
    await viewToggle.getByRole('button', { name: DOCS_COPY.docsViewGrid }).click();

    // 切换器每行显示文档数
    await page.locator('.docs-kb-card', { hasText: '续读库' }).locator('.docs-kb-card-link').click();
    await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
    await page.locator('.docs-kb-switcher-btn').click();
    const menu = page.getByRole('menu', { name: DOCS_COPY.docsKbSwitcher });
    await expect(menu).toContainText(DOCS_COPY.docsKbDocCount(0));
    await page.keyboard.press('Escape');

    // 左栏搜索清空按钮改为图标且带无障碍名称
    const search = page.getByRole('searchbox', { name: DOCS_COPY.docsKbSearchLabel });
    await search.fill('长');
    const clear = page.getByRole('button', { name: DOCS_COPY.docsKbSearchClear });
    await expect(clear).toBeVisible();
    await clear.click();
    await expect(search).toHaveValue('');

    await newRootDoc(page);
    await writeDoc(page, '长文档', ['## 开头', '', paragraphs('正文', 40)].join('\n'));
    await expect(page.locator('.docs-paper')).toContainText('正文第 1 段');

    // 离开 → 总览出现「继续阅读」；再次进入（全新挂载）后滚到 600 再离开
    await page.getByRole('button', { name: DOCS_COPY.docsBackToOverview }).click();
    await expect(page).toHaveURL(/#\/docs$/);
    const entry = page.locator('.docs-continue');
    await expect(entry).toContainText(DOCS_COPY.docsKbContinueReadingLabel);
    await expect(entry).toContainText('长文档');
    await expect(entry).toContainText('续读库');
    await entry.click();
    await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
    await expect(page.locator('.docs-paper')).toContainText('正文第 1 段');
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(120);
    await page.getByRole('button', { name: DOCS_COPY.docsBackToOverview }).click();
    await expect(page).toHaveURL(/#\/docs$/);

    // 再次进入同一文档（内容未变）恢复阅读位置
    await page.locator('.docs-continue').click();
    await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY)), { timeout: 4000 }).toBeGreaterThan(540);

    // 编辑保存后内容已变 → 再点继续阅读回到顶部
    await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
    await page.locator('.ProseMirror').click();
    await page.keyboard.press('Meta+End');
    await page.keyboard.type('补一句');
    await page.waitForTimeout(700);
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    // 即使离开前滚动到 600，内容已变也不应恢复旧位置
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(120);
    await page.getByRole('button', { name: DOCS_COPY.docsBackToOverview }).click();
    await expect(page.locator('.docs-continue')).toBeVisible();
    await page.locator('.docs-continue').click();
    await expect(page.locator('.docs-paper')).toContainText('补一句');
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY)), { timeout: 4000 }).toBeLessThan(5);

    // 删除文档后总览不再出现死入口（等页面恢复后的布局稳定再开菜单）
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: DOCS_COPY.docsMoreMenu }).click();
    await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsDelete }).click();
    await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
    await page.getByRole('button', { name: DOCS_COPY.docsBackToOverview }).click();
    await expect(page).toHaveURL(/#\/docs$/);
    await expect(page.locator('.docs-continue')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('知识库工作区整页一纸：文档页无独立白卡片，白底铺到窗口四边，左栏分隔线贯穿整页（M106-02）', async ({ page }) => {
    await waitReady(page);
    await createKb(page, '整纸库');
    await newRootDoc(page);
    await writeDoc(page, '短文', '一句话。');
    await expect(page.locator('.docs-paper')).toContainText('一句话。');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(150);

    const layout = await page.evaluate(() => {
      const read = (sel: string) => {
        const el = document.querySelector(sel);
        if (!el) throw new Error(`缺少 ${sel}`);
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return { x: r.x, w: r.width, bottom: r.bottom, bg: cs.backgroundColor, border: cs.borderTopWidth, radius: cs.borderTopLeftRadius, shadow: cs.boxShadow };
      };
      const probe = document.createElement('div');
      probe.style.background = 'var(--surface)';
      document.body.appendChild(probe);
      const surface = getComputedStyle(probe).backgroundColor;
      probe.remove();
      const bodyBefore = getComputedStyle(document.body, '::before');
      const pageEl = document.querySelector('.docs-kb-page');
      if (!pageEl) throw new Error('缺少 .docs-kb-page');
      const pageRect = pageEl.getBoundingClientRect();
      const line = getComputedStyle(pageEl, '::before');
      return {
        surface,
        bodyBg: bodyBefore.backgroundColor,
        bodyBgImage: bodyBefore.backgroundImage,
        shell: read('.docs-shell'),
        rail: read('.docs-rail'),
        col: read('.docs-col'),
        outline: read('.docs-outline'),
        page: { x: pageRect.x, y: pageRect.y, bottom: pageRect.bottom },
        line: { display: line.display, width: line.width, top: parseFloat(line.top), bottom: line.bottom, left: line.left },
        viewport: { w: window.innerWidth, h: window.innerHeight },
        scrollH: document.documentElement.scrollHeight,
        scrollW: document.documentElement.scrollWidth,
      };
    });

    // 白底整页铺满：路由内首屏固定底纹换成 --surface 白纸色（无纹理），纸面直达四边、短文档不出现多余滚动
    expect(layout.bodyBg).toBe(layout.surface);
    expect(layout.bodyBgImage).toBe('none');
    expect(layout.scrollW).toBe(layout.viewport.w);
    expect(layout.scrollH).toBeLessThanOrEqual(layout.viewport.h + 1);
    expect(layout.page.bottom).toBeGreaterThanOrEqual(layout.viewport.h - 1);

    // 文档页不再是独立白卡片：无背景块、无描边、无圆角、无投影
    expect(layout.shell.bg).toBe('rgba(0, 0, 0, 0)');
    expect(layout.shell.border).toBe('0px');
    expect(layout.shell.radius).toBe('0px');
    expect(layout.shell.shadow).toBe('none');

    // 阅读排布不变：正文列 760px、大纲 224px
    expect(layout.col.w).toBe(760);
    expect(layout.outline.w).toBe(224);

    // 左栏发丝分隔线从窗口顶边贯穿到整页底部，落在左栏右缘
    expect(layout.line.display).not.toBe('none');
    expect(layout.line.width).toBe('1px');
    expect(layout.line.left).toBe('232px');
    expect(layout.line.bottom).toBe('0px');
    expect(layout.page.y + layout.line.top).toBeLessThanOrEqual(1);
    expect(Math.abs(layout.rail.x + layout.rail.w - (layout.page.x + 232))).toBeLessThanOrEqual(2);

    // 知识库首页同在一张整纸上：不再套独立白卡描边 / 圆角 / 投影
    await page.locator('.docs-rail-nav-item', { hasText: DOCS_COPY.docsKbNavHome }).click();
    await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
    await expect(page.locator('.docs-kb-sheet')).toBeVisible();
    const sheet = await page.evaluate(() => {
      const el = document.querySelector('.docs-kb-sheet');
      if (!el) throw new Error('缺少 .docs-kb-sheet');
      const cs = getComputedStyle(el);
      return { bg: cs.backgroundColor, border: cs.borderTopWidth, radius: cs.borderTopLeftRadius, shadow: cs.boxShadow };
    });
    expect(sheet.bg).toBe('rgba(0, 0, 0, 0)');
    expect(sheet.border).toBe('0px');
    expect(sheet.radius).toBe('0px');
    expect(sheet.shadow).toBe('none');
  });
});
