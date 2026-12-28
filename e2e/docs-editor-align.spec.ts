import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { trackErrors, waitReady } from './helpers.ts';

const SHOT_DIR = '.screenshots/m151-01';

async function openNewDoc(page: Page, title: string): Promise<void> {
  await page.getByRole('button', { name: '知识库', exact: true }).click();
  await expect(page).toHaveURL(/#\/docs$/);
  await page.getByRole('button', { name: DOCS_COPY.docsNewKb }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(DOCS_COPY.docsKbNameLabel).fill(title);
  await dialog.getByRole('button', { name: DOCS_COPY.docsCreate }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+$/);
  await page.locator('.docs-rail-new').click();
  await page.getByRole('menu').getByRole('menuitem', { name: DOCS_COPY.docsNewDoc }).click();
  await expect(page).toHaveURL(/#\/docs\/[^/]+\/[^/]+$/);
  await expect(page.getByRole('heading', { name: DOCS_COPY.docsUnnamed })).toBeVisible();
}

/** 用原生 setter 触发 React onChange（原生取色器在自动化里只能这样赋值） */
async function pickNativeColor(page: Page, label: string, hex: string): Promise<void> {
  await page.getByLabel(label).evaluate((el, value) => {
    const input = el as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, hex);
}

async function enterEdit(page: Page): Promise<void> {
  await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
  await expect(page.locator('[data-docs-editor]')).toBeVisible();
  await expect(page.locator('.ProseMirror')).toBeVisible();
}

test.describe('段落对齐与字体颜色 A 字形（M151-01 / ADR-0063）', () => {
  test('对齐菜单与快捷键：四选项可切换、保存为块尾标记、阅读态生效、刷新保留', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await openNewDoc(page, '段落对齐');
    await enterEdit(page);
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('第一段居中对齐');
    await page.keyboard.press('Shift+Home');

    const toolbar = page.locator('.docs-selection-toolbar');
    await expect(toolbar).toBeVisible();
    const alignBtn = toolbar.getByRole('button', { name: DOCS_COPY.docsAlignButtonLabel, exact: true });
    await expect(alignBtn).toBeVisible();
    await alignBtn.click();

    const menu = page.getByRole('menu', { name: DOCS_COPY.docsAlignMenuLabel });
    await expect(menu).toBeVisible();
    for (const label of [
      DOCS_COPY.docsAlignLeft,
      DOCS_COPY.docsAlignCenter,
      DOCS_COPY.docsAlignRight,
      DOCS_COPY.docsAlignJustify,
    ]) {
      await expect(menu.getByRole('menuitemradio', { name: label, exact: true })).toBeVisible();
    }
    await expect(menu.getByRole('menuitemradio', { name: DOCS_COPY.docsAlignLeft, exact: true })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    mkdirSync(SHOT_DIR, { recursive: true });
    await page.screenshot({ path: `${SHOT_DIR}/1440-light-align-menu.png` });

    await menu.getByRole('menuitemradio', { name: DOCS_COPY.docsAlignCenter, exact: true }).click();
    await expect(menu).toHaveCount(0);
    await expect(pm.locator('p').first()).toHaveAttribute('style', /text-align:\s*center/);

    // 快捷键：⌘⇧J 两端 / ⌘⇧R 右对齐 / ⌘⇧L 左对齐（清除）/ ⌘⇧E 居中
    await page.keyboard.press('Meta+Shift+J');
    await expect(pm.locator('p').first()).toHaveAttribute('style', /text-align:\s*justify/);
    await page.keyboard.press('Meta+Shift+R');
    await expect(pm.locator('p').first()).toHaveAttribute('style', /text-align:\s*right/);
    await page.keyboard.press('Meta+Shift+L');
    await expect(pm.locator('p').first()).not.toHaveAttribute('style', /text-align/);
    await page.keyboard.press('Meta+Shift+E');
    await expect(pm.locator('p').first()).toHaveAttribute('style', /text-align:\s*center/);

    // 当前对齐回显：菜单居中项勾选、触发按钮图标可访问名保持不变
    await alignBtn.click();
    await expect(menu.getByRole('menuitemradio', { name: DOCS_COPY.docsAlignCenter, exact: true })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);

    // 保存后源码模式含块尾标记
    await page.waitForTimeout(700);
    await page.locator('.docs-toolbar').getByRole('button', { name: DOCS_COPY.docsSourceMode, exact: true }).click();
    const cm = page.locator('.cm-content');
    await expect(cm).toBeVisible();
    await expect(cm).toContainText('第一段居中对齐<!--align:center-->');

    // 退出编辑：阅读态 text-align 生效，刷新后仍在
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    const paper = page.locator('.docs-paper');
    await expect(paper.locator('p').first()).toHaveAttribute('style', /text-align:\s*center/);
    await page.reload();
    await expect(page.locator('.docs-paper p').first()).toHaveAttribute('style', /text-align:\s*center/);

    // 无障碍：编辑态对齐菜单打开无严重问题
    await enterEdit(page);
    await page.locator('.ProseMirror').click();
    await page.keyboard.press('Meta+a');
    await toolbar.getByRole('button', { name: DOCS_COPY.docsAlignButtonLabel, exact: true }).click();
    await expect(menu).toBeVisible();
    const axe = await new AxeBuilder({ page }).analyze();
    const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious, JSON.stringify(serious.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('字体颜色色板渲染为 A 字形、背景颜色仍为色块，默认 A 与可访问名不变', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await openNewDoc(page, 'A 字形色板');
    await enterEdit(page);
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('颜色面板');
    await page.keyboard.press('Shift+Home');

    const toolbar = page.locator('.docs-selection-toolbar');
    const colorBtn = toolbar.getByRole('button', { name: DOCS_COPY.docsColorButtonLabel, exact: true });
    await colorBtn.click();
    const panel = page.getByRole('dialog', { name: DOCS_COPY.docsColorPanelLabel });
    await expect(panel).toBeVisible();

    const letterSwatches = panel.locator('.docs-color-swatch.is-letter');
    await expect(letterSwatches).toHaveCount(7);
    for (const swatch of await letterSwatches.all()) await expect(swatch).toHaveText('A');

    const red = panel.getByRole('button', {
      name: DOCS_COPY.docsColorSwatch(DOCS_COPY.docsTextColor, DOCS_COPY.docsColorRed),
    });
    await expect(red).toHaveText('A');
    await expect(red).toHaveClass(/is-letter/);
    const defaultSwatch = panel.getByRole('button', {
      name: DOCS_COPY.docsColorSwatch(DOCS_COPY.docsTextColor, DOCS_COPY.docsColorDefault),
    });
    await expect(defaultSwatch).toHaveText('A');

    const bgYellow = panel
      .getByRole('button', { name: DOCS_COPY.docsColorSwatch(DOCS_COPY.docsTextBg, DOCS_COPY.docsColorYellow) })
      .first();
    await expect(bgYellow).not.toHaveClass(/is-letter/);
    await expect(bgYellow).toHaveText('');

    mkdirSync(SHOT_DIR, { recursive: true });
    await page.screenshot({ path: `${SHOT_DIR}/1440-light-color-panel.png` });

    // 应用字体色与自定义取色后，我的配色文字项仍显示 A 字形
    await red.click();
    await expect(pm.locator('span.docs-text-color')).toHaveText('颜色面板');
    await colorBtn.click();
    await pickNativeColor(page, DOCS_COPY.docsColorCustom(DOCS_COPY.docsTextColor), '#336699');
    await expect(panel).toHaveCount(0);
    await expect(pm.locator('span.docs-text-color')).toHaveAttribute('style', /--docs-inline-color:\s*#336699/);
    await colorBtn.click();
    const mySwatch = panel.locator('.docs-color-grid').last().locator('.docs-color-swatch.is-letter');
    await expect(mySwatch).toHaveCount(1);
    await expect(mySwatch).toHaveText('A');

    const axe = await new AxeBuilder({ page }).analyze();
    const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious, JSON.stringify(serious.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('1440 深色主题：对齐菜单与配色面板可读、axe 0 serious', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await openNewDoc(page, '深色对齐');
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.evaluate(() => localStorage.setItem('note.theme', 'dark'));
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await enterEdit(page);
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('深色主题对齐与配色');
    await page.keyboard.press('Shift+Home');

    const toolbar = page.locator('.docs-selection-toolbar');
    await toolbar.getByRole('button', { name: DOCS_COPY.docsAlignButtonLabel, exact: true }).click();
    const menu = page.getByRole('menu', { name: DOCS_COPY.docsAlignMenuLabel });
    await expect(menu).toBeVisible();
    mkdirSync(SHOT_DIR, { recursive: true });
    await page.screenshot({ path: `${SHOT_DIR}/1440-dark-align-menu.png` });
    const alignAxe = await new AxeBuilder({ page }).analyze();
    expect(
      alignAxe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
      JSON.stringify(alignAxe.violations.map((v) => v.id)),
    ).toEqual([]);
    await page.keyboard.press('Escape');

    await toolbar.getByRole('button', { name: DOCS_COPY.docsColorButtonLabel, exact: true }).click();
    const panel = page.getByRole('dialog', { name: DOCS_COPY.docsColorPanelLabel });
    await expect(panel).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/1440-dark-color-panel.png` });
    const colorAxe = await new AxeBuilder({ page }).analyze();
    expect(
      colorAxe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
      JSON.stringify(colorAxe.violations.map((v) => v.id)),
    ).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('390 窄屏：浮条、对齐菜单与配色面板钳制在视口内', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '窄屏对齐');
    await enterEdit(page);
    await page.setViewportSize({ width: 390, height: 844 });
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('窄屏对齐测试');
    await page.keyboard.press('Shift+Home');
    const toolbar = page.locator('.docs-selection-toolbar');
    await expect(toolbar).toBeVisible();
    const barBox = await toolbar.boundingBox();
    expect(barBox).not.toBeNull();
    expect(barBox!.x).toBeGreaterThanOrEqual(0);
    expect(barBox!.x + barBox!.width).toBeLessThanOrEqual(390);
    await toolbar.getByRole('button', { name: DOCS_COPY.docsAlignButtonLabel, exact: true }).click();
    const menu = page.getByRole('menu', { name: DOCS_COPY.docsAlignMenuLabel });
    await expect(menu).toBeVisible();
    const menuBox = await menu.boundingBox();
    expect(menuBox).not.toBeNull();
    expect(menuBox!.x).toBeGreaterThanOrEqual(0);
    expect(menuBox!.x + menuBox!.width).toBeLessThanOrEqual(390);
    mkdirSync(SHOT_DIR, { recursive: true });
    await page.screenshot({ path: `${SHOT_DIR}/390-light-align-menu.png` });
    await page.keyboard.press('Escape');

    await toolbar.getByRole('button', { name: DOCS_COPY.docsColorButtonLabel, exact: true }).click();
    const panel = page.getByRole('dialog', { name: DOCS_COPY.docsColorPanelLabel });
    await expect(panel).toBeVisible();
    const panelBox = await panel.boundingBox();
    expect(panelBox).not.toBeNull();
    expect(panelBox!.x).toBeGreaterThanOrEqual(0);
    expect(panelBox!.x + panelBox!.width).toBeLessThanOrEqual(390);
  });
});
