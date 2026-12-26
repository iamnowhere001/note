import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { DOCS_COPY } from '../apps/web/src/design/docsCopy.ts';
import { myColorLabel } from '../apps/web/src/design/docsEditorColors.ts';
import { trackErrors, waitReady } from './helpers.ts';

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

async function enterEdit(page: Page): Promise<void> {
  await page.getByRole('button', { name: DOCS_COPY.docsEdit, exact: true }).click();
  await expect(page.locator('[data-docs-editor]')).toBeVisible();
  await expect(page.locator('.ProseMirror')).toBeVisible();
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

test.describe('编辑态行内格式：下划线 / 字体颜色 / 背景颜色 / 清除格式（M104-01）', () => {
  test('浮条含下划线、颜色与清除格式；配色面板应用字体色 / 背景色并可恢复默认；保存、源码与阅读态一致', async ({
    page,
  }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await openNewDoc(page, '行内格式');
    await enterEdit(page);
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('行内格式测试');
    await page.keyboard.press('Shift+Home');

    const toolbar = page.locator('.docs-selection-toolbar');
    await expect(toolbar).toBeVisible();
    for (const name of [
      DOCS_COPY.docsBold,
      DOCS_COPY.docsStrike,
      DOCS_COPY.docsItalic,
      DOCS_COPY.docsUnderline,
      DOCS_COPY.docsInsertLink,
      DOCS_COPY.docsInlineCode,
      DOCS_COPY.docsColorButtonLabel,
      DOCS_COPY.docsClearFormat,
    ]) {
      await expect(toolbar.getByRole('button', { name, exact: true })).toBeVisible();
    }

    // 下划线
    await toolbar.getByRole('button', { name: DOCS_COPY.docsUnderline, exact: true }).click();
    await expect(pm.locator('u.docs-underline')).toHaveText('行内格式测试');

    // 配色面板：字体颜色
    const colorBtn = toolbar.getByRole('button', { name: DOCS_COPY.docsColorButtonLabel, exact: true });
    await colorBtn.click();
    const panel = page.getByRole('dialog', { name: DOCS_COPY.docsColorPanelLabel });
    await expect(panel).toBeVisible();
    for (const group of [DOCS_COPY.docsTextColor, DOCS_COPY.docsTextBg, DOCS_COPY.docsMyColors]) {
      await expect(panel.getByRole('region', { name: group })).toBeVisible();
    }
    await expect(panel.getByRole('button', { name: DOCS_COPY.docsRestoreDefault, exact: true })).toBeVisible();
    await panel
      .getByRole('button', { name: DOCS_COPY.docsColorSwatch(DOCS_COPY.docsTextColor, DOCS_COPY.docsColorRed) })
      .click();
    await expect(panel).toHaveCount(0);
    const textColorSpan = pm.locator('span.docs-text-color');
    await expect(textColorSpan).toHaveText('行内格式测试');
    await expect(textColorSpan).toHaveAttribute('style', /--docs-inline-color:\s*#c23a30/);

    // 背景颜色（浅色行）
    await colorBtn.click();
    await panel
      .getByRole('button', { name: DOCS_COPY.docsColorSwatch(DOCS_COPY.docsTextBg, DOCS_COPY.docsColorYellow) })
      .first()
      .click();
    const bgSpan = pm.locator('span.docs-text-bg');
    await expect(bgSpan).toHaveText('行内格式测试');
    await expect(bgSpan).toHaveAttribute('style', /--docs-inline-bg:\s*#fff3c4/);

    // 激活态回显（当前字体色 / 背景色）
    await colorBtn.click();
    await expect(
      panel.getByRole('button', { name: DOCS_COPY.docsColorSwatch(DOCS_COPY.docsTextColor, DOCS_COPY.docsColorRed) }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      panel
        .getByRole('button', { name: DOCS_COPY.docsColorSwatch(DOCS_COPY.docsTextBg, DOCS_COPY.docsColorYellow) })
        .first(),
    ).toHaveAttribute('aria-pressed', 'true');

    // 恢复默认：只清字体色与背景色，保留其它格式（下划线）
    await panel.getByRole('button', { name: DOCS_COPY.docsRestoreDefault, exact: true }).click();
    await expect(pm.locator('span.docs-text-color')).toHaveCount(0);
    await expect(pm.locator('span.docs-text-bg')).toHaveCount(0);
    await expect(pm.locator('u.docs-underline')).toHaveText('行内格式测试');

    // 再次应用字体色与背景色，保存后源码模式写出白名单标签
    await colorBtn.click();
    await panel
      .getByRole('button', { name: DOCS_COPY.docsColorSwatch(DOCS_COPY.docsTextColor, DOCS_COPY.docsColorRed) })
      .click();
    await expect(pm.locator('span.docs-text-color')).toHaveCount(1);
    await colorBtn.click();
    await panel
      .getByRole('button', { name: DOCS_COPY.docsColorSwatch(DOCS_COPY.docsTextBg, DOCS_COPY.docsColorYellow) })
      .first()
      .click();
    await expect(pm.locator('span.docs-text-bg')).toHaveCount(1);
    await page.waitForTimeout(700);
    await page.locator('.docs-toolbar').getByRole('button', { name: DOCS_COPY.docsSourceMode, exact: true }).click();
    const cm = page.locator('.cm-content');
    await expect(cm).toBeVisible();
    await expect(cm).toContainText('<u>');
    await expect(cm).toContainText('</u>');
    await expect(cm).toContainText('color:#c23a30');
    await expect(cm).toContainText('background-color:#fff3c4');
    await expect(cm).toContainText('行内格式测试');

    // 退出编辑：阅读态渲染为下划线 + 字体着色 + 背景着色
    await page.keyboard.press('Meta+Enter');
    await expect(page.locator('[data-docs-editor]')).toHaveCount(0);
    const paper = page.locator('.docs-paper');
    await expect(paper.locator('u.docs-underline')).toHaveText('行内格式测试');
    await expect(paper.locator('span.docs-text-color')).toHaveText('行内格式测试');
    await expect(paper.locator('span.docs-text-color')).toHaveAttribute('style', /--docs-inline-color:\s*#c23a30/);
    await expect(paper.locator('span.docs-text-bg')).toHaveAttribute('style', /--docs-inline-bg:\s*#fff3c4/);
    // 主题混合后的实际渲染色：不是原始 hex，背景有可见底色
    const rendered = await paper.locator('span.docs-text-color').evaluate((el) => {
      const cs = getComputedStyle(el);
      const bg = el.closest('.docs-paper')!.querySelector('span.docs-text-bg')!;
      return { color: cs.color, bg: getComputedStyle(bg).backgroundColor };
    });
    expect(rendered.color).not.toBe('rgb(194, 58, 48)');
    expect(rendered.color).toMatch(/^(rgb|color)\(/);
    expect(rendered.bg).not.toBe('rgba(0, 0, 0, 0)');

    // 刷新后仍在
    await page.reload();
    await expect(page.locator('.docs-paper u.docs-underline')).toHaveText('行内格式测试');
    await expect(page.locator('.docs-paper span.docs-text-color')).toHaveAttribute('style', /--docs-inline-color:\s*#c23a30/);
    await expect(page.locator('.docs-paper span.docs-text-bg')).toHaveAttribute('style', /--docs-inline-bg:\s*#fff3c4/);

    // 无障碍：编辑态打开配色面板无严重问题
    await enterEdit(page);
    await page.locator('.ProseMirror').click();
    await page.keyboard.press('Meta+a');
    await toolbar.getByRole('button', { name: DOCS_COPY.docsColorButtonLabel, exact: true }).click();
    await expect(panel).toBeVisible();
    const axe = await new AxeBuilder({ page }).analyze();
    const serious = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious, JSON.stringify(serious.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('自定义取色写入我的配色并本机记住；清除格式移除全部行内格式；⌘U 切换下划线', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '自定义配色');
    await enterEdit(page);
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('自定义颜色');
    await page.keyboard.press('Shift+Home');
    const toolbar = page.locator('.docs-selection-toolbar');
    const colorBtn = toolbar.getByRole('button', { name: DOCS_COPY.docsColorButtonLabel, exact: true });
    const panel = page.getByRole('dialog', { name: DOCS_COPY.docsColorPanelLabel });

    // 自定义字体颜色
    await colorBtn.click();
    await pickNativeColor(page, DOCS_COPY.docsColorCustom(DOCS_COPY.docsTextColor), '#336699');
    await expect(panel).toHaveCount(0);
    await expect(pm.locator('span.docs-text-color')).toHaveAttribute('style', /--docs-inline-color:\s*#336699/);

    // 我的配色出现该颜色（角色 · 色值），刷新后仍可复用
    const stored = await page.evaluate(() => localStorage.getItem('note.docs.myColors'));
    expect(stored).toContain('#336699');
    await page.waitForTimeout(400);
    await page.reload();
    await enterEdit(page);
    await page.locator('.ProseMirror').click();
    await page.keyboard.press('Meta+a');
    await colorBtn.click();
    await expect(
      panel.getByRole('button', {
        name: DOCS_COPY.docsColorSwatch(DOCS_COPY.docsMyColors, myColorLabel('#336699', DOCS_COPY.docsTextColor)),
      }),
    ).toBeVisible();

    // 我的配色点击可复用（先恢复默认，再点我的配色）
    await panel.getByRole('button', { name: DOCS_COPY.docsRestoreDefault, exact: true }).click();
    await expect(pm.locator('span.docs-text-color')).toHaveCount(0);
    await colorBtn.click();
    await panel
      .getByRole('button', {
        name: DOCS_COPY.docsColorSwatch(DOCS_COPY.docsMyColors, myColorLabel('#336699', DOCS_COPY.docsTextColor)),
      })
      .click();
    await expect(pm.locator('span.docs-text-color')).toHaveAttribute('style', /--docs-inline-color:\s*#336699/);

    // 叠加加粗 + 下划线后清除格式：全部行内格式移除
    await page.keyboard.press('Meta+a');
    await toolbar.getByRole('button', { name: DOCS_COPY.docsBold, exact: true }).click();
    await expect(pm.locator('strong')).toHaveCount(1);
    await toolbar.getByRole('button', { name: DOCS_COPY.docsClearFormat, exact: true }).click();
    await expect(pm.locator('strong')).toHaveCount(0);
    await expect(pm.locator('u.docs-underline')).toHaveCount(0);
    await expect(pm.locator('span.docs-text-color')).toHaveCount(0);
    await expect(pm).toContainText('自定义颜色');

    // ⌘U 切换下划线
    await page.keyboard.press('Meta+a');
    await page.keyboard.press('Meta+u');
    await expect(pm.locator('u.docs-underline')).toHaveText('自定义颜色');
    await page.keyboard.press('Meta+u');
    await expect(pm.locator('u.docs-underline')).toHaveCount(0);

    // 保持选区时浮条不因点面板失焦消失；Esc 只关面板
    await page.keyboard.press('Meta+a');
    await colorBtn.click();
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(page.locator('[data-docs-editor]')).toHaveCount(1);
    await expect(toolbar).toBeVisible();
  });
});

test.describe('行内格式浮条与配色面板窄屏适配', () => {
  test('390 视口下浮条与配色面板不溢出视口', async ({ page }) => {
    await waitReady(page);
    await openNewDoc(page, '窄屏配色');
    await enterEdit(page);
    await page.setViewportSize({ width: 390, height: 844 });
    const pm = page.locator('.ProseMirror');
    await pm.click();
    await page.keyboard.type('窄屏测试文字');
    await page.keyboard.press('Shift+Home');
    const toolbar = page.locator('.docs-selection-toolbar');
    await expect(toolbar).toBeVisible();
    const bar = await toolbar.boundingBox();
    expect(bar).not.toBeNull();
    expect(bar!.x).toBeGreaterThanOrEqual(0);
    expect(bar!.x + bar!.width).toBeLessThanOrEqual(390);

    await toolbar.getByRole('button', { name: DOCS_COPY.docsColorButtonLabel, exact: true }).click();
    const panel = page.getByRole('dialog', { name: DOCS_COPY.docsColorPanelLabel });
    await expect(panel).toBeVisible();
    const box = await panel.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);
  });
});