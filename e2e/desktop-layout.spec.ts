import { expect, test, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { sendNote, trackErrors, waitReady } from './helpers.ts';

/**
 * M143-01 桌面分辨率适配守卫：从 13 寸 MacBook Air 缩放档（1024×665）到 4K 外接屏，锁定三档版心 / 侧栏 / 顶栏
 * 与弹窗矮视口兜底，防止版心写死或弹窗被裁回归。
 */

interface ViewportCase {
  label: string;
  width: number;
  height: number;
  sidebar: number;
  gutter: number;
  /** 各版心令牌档位在 tokens.css 里的期望值（px 或 none） */
  cols: { reading: number; stats: number; map: number; tools: number; kb: number | 'none' };
}

// 断点来自 tokens.css 尾部：紧凑 48rem–68.75rem、大屏一档 ≥105rem（1680）、大屏二档 ≥130rem（2080）
const VIEWPORTS: ViewportCase[] = [
  { label: '1024×665', width: 1024, height: 665, sidebar: 232, gutter: 24, cols: { reading: 760, stats: 760, map: 1180, tools: 1360, kb: 1520 } },
  { label: '1280×720', width: 1280, height: 720, sidebar: 252, gutter: 32, cols: { reading: 760, stats: 760, map: 1180, tools: 1360, kb: 1520 } },
  { label: '1470×956', width: 1470, height: 956, sidebar: 252, gutter: 32, cols: { reading: 760, stats: 760, map: 1180, tools: 1360, kb: 1520 } },
  { label: '1680×1050', width: 1680, height: 1050, sidebar: 272, gutter: 32, cols: { reading: 840, stats: 920, map: 1380, tools: 1520, kb: 'none' } },
  { label: '1920×1080', width: 1920, height: 1080, sidebar: 272, gutter: 32, cols: { reading: 840, stats: 920, map: 1380, tools: 1520, kb: 'none' } },
  { label: '2560×1440', width: 2560, height: 1440, sidebar: 288, gutter: 32, cols: { reading: 880, stats: 1000, map: 1500, tools: 1640, kb: 'none' } },
];

type WidthKind = 'reading' | 'stats' | 'map' | 'tools' | 'docs-kb';

const ROUTES: Array<{ hash: string; kind: WidthKind; wait: string; col: keyof ViewportCase['cols'] }> = [
  { hash: '#/', kind: 'reading', wait: '.view-in', col: 'reading' },
  { hash: '#/stats', kind: 'stats', wait: '.stats-page', col: 'stats' },
  { hash: '#/map', kind: 'map', wait: '.map-page', col: 'map' },
  { hash: '#/learn', kind: 'tools', wait: '.tools-overview', col: 'tools' },
  { hash: '#/docs', kind: 'tools', wait: '.docs-overview', col: 'tools' },
];

async function mainMetrics(page: Page) {
  return page.evaluate(() => {
    const main = document.querySelector('main') as HTMLElement;
    const cs = getComputedStyle(main);
    const rect = main.getBoundingClientRect();
    const topbar = document.querySelector('.topbar-inner') as HTMLElement | null;
    const sidebar = document.querySelector('.sidebar') as HTMLElement | null;
    const sideRect = sidebar?.getBoundingClientRect();
    return {
      kind: main.dataset.width,
      maxWidth: cs.maxWidth,
      width: Math.round(rect.width),
      right: Math.round(rect.right),
      paddingLeft: cs.paddingLeft,
      topbarMaxWidth: topbar ? getComputedStyle(topbar).maxWidth : null,
      topbarPaddingLeft: topbar ? getComputedStyle(topbar).paddingLeft : null,
      sidebarWidth: sideRect && sideRect.width > 0 ? Math.round(sideRect.width) : null,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    };
  });
}

async function createKb(page: Page, name: string): Promise<string> {
  await page.getByRole('button', { name: DOCS_COPY.docsNewKb }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(DOCS_COPY.docsKbNameLabel).fill(name);
  await dialog.getByRole('button', { name: DOCS_COPY.docsCreate, exact: true }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
  return page.url().split('#/docs/')[1]!.split('/')[0]!;
}

test.describe('桌面分辨率适配（M143-01）', () => {
  for (const vp of VIEWPORTS) {
    test(`${vp.label}：三档版心 / 侧栏 / 顶栏随宽度切换，关键路由无横向溢出，知识库工作区铺满窗口`, async ({ page }) => {
      test.setTimeout(120_000);
      const errors = trackErrors(page);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await waitReady(page);

      // 侧栏宽度：紧凑 232 / 默认 252 / 大屏 272 / 超大屏 288
      await expect.poll(async () => (await mainMetrics(page)).sidebarWidth).toBe(vp.sidebar);

      for (const r of ROUTES) {
        await page.evaluate((h) => { location.hash = h; }, r.hash);
        await page.locator(r.wait).first().waitFor({ state: 'visible', timeout: 30_000 });
        await expect(page.locator('main')).toHaveAttribute('data-width', r.kind);
        const expectedMax = vp.cols[r.col] === 'none' ? 'none' : `${vp.cols[r.col]}px`;
        // 版心令牌：data-width 对应 tokens.css 分档值
        await expect.poll(async () => (await mainMetrics(page)).maxWidth, { message: `${vp.label} ${r.hash} 版心 max-width` }).toBe(expectedMax);
        const m = await mainMetrics(page);
        // 实测宽度 = min(版心, 侧栏外可用宽)
        const expectedWidth = vp.cols[r.col] === 'none' ? vp.width : Math.min(vp.cols[r.col] as number, vp.width - vp.sidebar);
        expect(Math.abs(m.width - expectedWidth), `${vp.label} ${r.hash} 主列实测宽`).toBeLessThanOrEqual(1);
        // 无横向溢出、主列不出界
        expect(m.scrollWidth, `${vp.label} ${r.hash} 横向溢出`).toBeLessThanOrEqual(m.innerWidth + 1);
        expect(m.right, `${vp.label} ${r.hash} 主列右边界`).toBeLessThanOrEqual(vp.width + 1);
        // 紧凑桌面主列留白收紧到 24，其余 32；顶栏与所在阅读列对齐
        if (r.hash === '#/') {
          expect(m.paddingLeft).toBe(`${vp.gutter}px`);
          expect(m.topbarMaxWidth).toBe(`${vp.cols.reading}px`);
          expect(m.topbarPaddingLeft).toBe(`${vp.gutter}px`);
        }
      }

      // 知识库工作区（#/docs/<kbId>）：≥1680 白纸铺满窗口，其余 ≤1520 版心
      await page.evaluate(() => { location.hash = '#/docs'; });
      await page.locator('.docs-overview').waitFor({ state: 'visible', timeout: 30_000 });
      const kbId = await createKb(page, `视口${vp.label}`);
      await page.evaluate((id) => { location.hash = `#/docs/${id}`; }, kbId);
      await page.locator('.docs-kb-page').waitFor({ state: 'visible', timeout: 30_000 });
      await expect(page.locator('main')).toHaveAttribute('data-width', 'docs-kb');
      const kb = await mainMetrics(page);
      const expectedKbMax = vp.cols.kb === 'none' ? 'none' : `${vp.cols.kb}px`;
      expect(kb.maxWidth, `${vp.label} 知识库版心`).toBe(expectedKbMax);
      // 主区宽度 = 视口宽（知识库无侧栏、整纸铺满）
      expect(Math.abs(kb.width - vp.width), `${vp.label} 知识库主区宽度`).toBeLessThanOrEqual(1);
      if (vp.width >= 1680) expect(kb.maxWidth, `${vp.label} ≥1680 知识库无上限`).toBe('none');
      expect(kb.scrollWidth, `${vp.label} 知识库横向溢出`).toBeLessThanOrEqual(vp.width + 1);

      expect(errors).toEqual([]);
    });
  }
});

test.describe('桌面矮视口弹窗兜底（M143-01）', () => {
  for (const [width, height] of [[1024, 665], [720, 520]] as const) {
    test(`${width}×${height}：新建知识库弹窗面板不越出视口、内滚后可提交并建库`, async ({ page }) => {
      const errors = trackErrors(page);
      await page.setViewportSize({ width, height });
      await waitReady(page);
      await page.evaluate(() => { location.hash = '#/docs'; });
      await page.locator('.docs-overview').waitFor({ state: 'visible', timeout: 30_000 });

      await page.getByRole('button', { name: DOCS_COPY.docsNewKb }).first().click();
      const overlay = page.locator('.overlay.dialog-overlay');
      await expect(overlay).toBeVisible();
      const panel = overlay.locator('.dialog-panel');
      await expect(panel).toBeVisible();

      // 遮罩自身可滚，桌面端顶部留白收紧到 ≤48px（不再是 12vh）
      const shell = await overlay.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { overflowY: cs.overflowY, paddingTop: parseFloat(cs.paddingTop) };
      });
      expect(shell.overflowY).toBe('auto');
      if (width >= 768) expect(shell.paddingTop).toBeLessThanOrEqual(48);

      // 面板限高 100% 内滚：底边落在视口内，内容超出时面板出现内部滚动
      const geom = await panel.evaluate((el) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return {
          top: r.top, bottom: r.bottom,
          maxHeight: cs.maxHeight, overflowY: cs.overflowY,
          scrollHeight: el.scrollHeight, clientHeight: el.clientHeight,
          vh: window.innerHeight,
        };
      });
      expect(geom.maxHeight).not.toBe('none');
      expect(geom.overflowY).toBe('auto');
      expect(geom.top).toBeGreaterThanOrEqual(-1);
      expect(geom.bottom, '面板底边不越出视口').toBeLessThanOrEqual(height + 1);
      if (height < 700) expect(geom.scrollHeight).toBeGreaterThan(geom.clientHeight);

      // 提交按钮滚入后可点并成功建库
      await panel.getByLabel(DOCS_COPY.docsKbNameLabel).fill('矮视口知识库');
      const submit = panel.getByRole('button', { name: DOCS_COPY.docsCreate, exact: true });
      await submit.scrollIntoViewIfNeeded();
      await expect(submit).toBeInViewport();
      await submit.click();
      await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
      expect(errors).toEqual([]);
    });
  }

  test('自带内滚的标签排序与相关笔记弹窗不被通用兜底规则覆盖', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 665 });
    await waitReady(page);
    await sendNote(page, '#读书 读《卡片笔记写作法》：记下来只是开始，愿意回头看才算数。 #写作');
    await sendNote(page, '#读书 《卡片笔记写作法》的回顾：把新笔记和旧笔记连起来。 #写作');

    // 标签排序：保留自己的 82vh 限高与列表内滚（.tag-sort-panel 自身不变成滚动容器）
    const side = page.locator('.sidebar');
    await side.getByRole('button', { name: '标签排序' }).click();
    const sortDialog = page.getByRole('dialog', { name: COPY.tagSortTitle });
    await expect(sortDialog).toBeVisible();
    const sortPanel = sortDialog.locator('.tag-sort-panel');
    // tagsort.css 为按需动态加载：等自身 82vh 限高生效后再断言未被通用兜底规则覆盖
    await expect.poll(async () => sortPanel.evaluate((el) => parseFloat(getComputedStyle(el).maxHeight))).toBeCloseTo(665 * 0.82, 0);
    const sortStyle = await sortPanel.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { overflowY: cs.overflowY, listScrolls: (() => {
        const list = el.querySelector('.sort-list');
        return list ? getComputedStyle(list).overflowY : null;
      })() };
    });
    expect(sortStyle.overflowY).not.toBe('auto');
    expect(sortStyle.listScrolls).toBe('auto');
    await page.keyboard.press('Escape');
    await expect(sortDialog).toHaveCount(0);

    // 相关笔记：双栏弹窗保留自己的限高与内部滚动布局（overflow hidden，高度随内容）
    const card = page.locator('.memo-item').filter({ hasText: '记下来只是开始' });
    await card.hover();
    await card.getByRole('button', { name: COPY.relatedButton }).click();
    const related = page.locator('.related-dialog');
    await expect(page.getByRole('dialog', { name: COPY.relatedDialogTitle })).toBeVisible();
    await expect.poll(async () => related.evaluate((el) => getComputedStyle(el).overflowY)).toBe('hidden');
    const relatedStyle = await related.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { maxHeight: parseFloat(cs.maxHeight), vh: window.innerHeight };
    });
    expect(relatedStyle.maxHeight).toBeLessThanOrEqual(relatedStyle.vh - 48 + 1);
  });
});