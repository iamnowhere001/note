import { expect, test, type Browser, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { SEND_KEY, sendNote, trackErrors, waitReady } from './helpers.ts';

const COMPOSER = '[aria-label="笔记内容"][contenteditable]';
const EDITOR = '[aria-label="编辑笔记"][contenteditable]';
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lV3oWQAAAABJRU5ErkJggg==',
  'base64',
);

async function storedNotes(page: Page): Promise<Array<{ id: string; content: string; pinned: boolean; deletedAt: number | null }>> {
  return page.evaluate(() => {
    const store = (window as unknown as { __noteTest?: { store: { listNotes: () => Array<{ id: string; content: string; pinned: boolean; deletedAt: number | null }> } } }).__noteTest?.store;
    return store ? store.listNotes().map((n) => ({ id: n.id, content: n.content, pinned: n.pinned, deletedAt: n.deletedAt })) : [];
  });
}

/** 打开一条笔记右上角菜单并点击指定菜单项 */
async function menuAction(page: Page, item: { id: string }, name: string): Promise<void> {
  const card = page.locator(`.memo-item[data-note-id="${item.id}"]`);
  await card.locator('.memo-more').click();
  await page.getByRole('menu').getByRole('menuitem', { name }).click();
}

async function measure(locator: ReturnType<Page['locator']>): Promise<Array<{ w: number; h: number }>> {
  return locator.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height) };
    }),
  );
}

test.describe('交互细节回归（M12-01）', () => {
  test('已有正文时切换列表：光标留在原处，不丢字、不多空行', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await composer.click();
    await page.keyboard.type('第一行正文');
    await page.keyboard.press('Enter');
    await page.keyboard.type('第二行正文');
    await page.getByRole('button', { name: '无序列表' }).click();
    await page.keyboard.type('X');
    await composer.press(SEND_KEY);

    let notes = await storedNotes(page);
    expect(notes).toHaveLength(1);
    expect(notes[0]?.content).toBe('第一行正文\n- 第二行正文X');

    const item = page.locator('.memo-item').first();
    await expect(item.locator('.memo-body ul li')).toHaveText('第二行正文X');
    await expect(item.locator('.memo-body')).toContainText('第一行正文');

    // 编辑已有列表项：光标处再输入不丢字，取消列表后不多出空行
    await item.locator('.memo-body').dblclick();
    const editor = page.locator(EDITOR);
    await expect(editor).toBeVisible();
    await editor.click();
    await page.keyboard.press('End');
    await page.keyboard.type('Y');
    await item.getByRole('button', { name: '无序列表' }).click();
    await page.keyboard.type('Z');
    await editor.press(SEND_KEY);

    notes = await storedNotes(page);
    expect(notes[0]?.content).toBe('第一行正文\n第二行正文XYZ');
    expect(errors).toEqual([]);
  });

  test('加粗/下划线/删除线：选区格式不泄漏字面标记，编辑回填保留格式', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await composer.click();
    await page.keyboard.type('云淡风轻近午天');
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    const floatBar = page.locator('.rich-float-toolbar');
    await expect(floatBar).toBeVisible();
    await floatBar.getByRole('button', { name: '加粗' }).click();
    await floatBar.getByRole('button', { name: '下划线' }).click();
    await floatBar.getByRole('button', { name: '删除线' }).click();
    await composer.press(SEND_KEY);

    const item = page.locator('.memo-item').first();
    await expect(item.locator('.memo-body strong')).toContainText('午天');
    await expect(item.locator('.memo-body u')).toContainText('午天');
    await expect(item.locator('.memo-body s')).toContainText('午天');
    await expect(item.locator('.memo-body')).not.toContainText('**');
    await expect(item.locator('.memo-body')).not.toContainText('__');
    await expect(item.locator('.memo-body')).not.toContainText('~~');

    await item.locator('.memo-body').dblclick();
    const editor = page.locator(EDITOR);
    await expect(editor.locator('strong')).toContainText('午天');
    await expect(editor.locator('u')).toContainText('午天');
    await expect(editor.locator('s')).toContainText('午天');
    await expect(editor).not.toContainText('**');
    await page.getByRole('button', { name: COPY.cancel }).click();
    expect(errors).toEqual([]);
  });

  test('从正文/标签页/编辑菜单打开编辑后，取消或保存都回到原笔记位置并归还焦点', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    for (let i = 0; i < 10; i++) await sendNote(page, `第 ${i + 1} 条笔记 #回顾素材 `);
    // 最后一条笔记同时带标签和图片
    const composer = page.locator(COMPOSER);
    await composer.click();
    await composer.fill('带标签和图片的笔记 #回顾素材 ');
    await composer.press('Escape');
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PNG_1PX });
    await expect(page.locator('.composer img')).toBeVisible();
    await page.locator('.composer-send').click();
    // 等新笔记的入场/「墨迹未干」光环动画结束再测量位置
    await page.waitForTimeout(1900);
    const notes = await storedNotes(page);
    const target = notes.find((n) => n.content.includes('带标签和图片的笔记'));
    expect(target).toBeTruthy();
    const card = page.locator(`.memo-item[data-note-id="${target!.id}"]`);
    await expect(card.locator('.attachment-thumb')).toBeVisible();

    await card.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const before = await card.evaluate((el) => el.getBoundingClientRect().top);

    // 1) 从正文双击进入编辑 → 取消（用 dispatchEvent 模拟双击，避免测试框架自己滚动页面）
    await card.locator('.memo-body').dispatchEvent('dblclick');
    const editor = page.locator(EDITOR);
    await expect(editor).toBeVisible();
    await page.getByRole('button', { name: COPY.cancel }).click();
    await expect(editor).toHaveCount(0);
    await expect(card.locator('.memo-more')).toBeFocused();
    const afterBody = await card.evaluate((el) => el.getBoundingClientRect().top);
    expect(Math.abs(afterBody - before)).toBeLessThanOrEqual(2);

    // 2) 从「…」菜单进入编辑 → Esc 取消（同样回到笔记）
    // 2) 从「…」菜单进入编辑 → Esc 取消（同样回到笔记）
    await card.locator('.memo-more').click();
    await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(editor).toBeVisible();
    await editor.press('Escape');
    await expect(editor).toHaveCount(0);
    await expect(card.locator('.memo-more')).toBeFocused();
    const afterEsc = await card.evaluate((el) => el.getBoundingClientRect().top);
    expect(Math.abs(afterEsc - before)).toBeLessThanOrEqual(2);

    // 3) 菜单 Esc 关闭后焦点回到触发按钮
    await card.locator('.memo-more').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(card.locator('.memo-more')).toBeFocused();

    // 4) 从标签页进入编辑 → 保存后仍在原笔记位置并归还焦点
    await page.evaluate(() => {
      location.hash = `#/tags/${encodeURIComponent('回顾素材')}`;
    });
    await expect(page.locator(COMPOSER)).toContainText('#回顾素材');
    // 等标签页视图的入场动效结束再测量位置
    await page.waitForTimeout(400);
    const tagCard = page.locator(`.memo-item[data-note-id="${target!.id}"]`);
    await tagCard.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const tagBefore = await tagCard.evaluate((el) => el.getBoundingClientRect().top);
    await tagCard.locator('.memo-body').dispatchEvent('dblclick');
    const tagEditor = page.locator(EDITOR);
    await expect(tagEditor).toBeVisible();
    await expect(tagEditor).toBeFocused();
    await page.keyboard.type('。');
    await page.getByRole('button', { name: COPY.save }).click();
    await expect(tagEditor).toHaveCount(0);
    await expect(tagCard.locator('.memo-more')).toBeFocused();
    await expect(tagCard.locator('.memo-body')).toContainText('。');
    const tagAfter = await tagCard.evaluate((el) => el.getBoundingClientRect().top);
    expect(Math.abs(tagAfter - tagBefore)).toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
  });

  test('刚创建的笔记进入编辑或打开菜单时，状态描边不被新卡动画覆盖', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '新笔记立即可编辑');
    const card = page.locator('.memo-item').first();
    await card.locator('.memo-body').dblclick();
    await expect(card).toHaveClass(/is-editing/);
    const style = await card.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { animationName: cs.animationName, boxShadow: cs.boxShadow };
    });
    expect(style.animationName).not.toContain('fresh-glow');
    expect(style.boxShadow).toContain('0px 0px 0px 4px');
    await page.getByRole('button', { name: COPY.cancel }).click();
  });

  test('仅本机模式：菜单不提供复制链接，复制正文得到可离线带走的纯文本；定位高亮与未找到提示', async ({ page, context }) => {
    const errors = trackErrors(page);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await composer.click();
    await page.keyboard.type('第一行 重点 文本');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    await page.locator('.rich-float-toolbar').getByRole('button', { name: COPY.composerBold }).click();
    await composer.press(SEND_KEY);
    const notes = await storedNotes(page);
    const note = notes[0]!;
    const card = page.locator(`.memo-item[data-note-id="${note.id}"]`);

    await card.locator('.memo-more').click();
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: COPY.copyContent })).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: COPY.copyLink })).toHaveCount(0);
    await menu.getByRole('menuitem', { name: COPY.copyContent }).click();
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    expect(clip).toBe('第一行 重点 文本');
    expect(clip).not.toContain('http');
    expect(clip).not.toContain('#/note/');
    await page.keyboard.press('Escape');

    // 有定位目标：高亮
    await page.evaluate((id) => {
      location.hash = `#/note/${encodeURIComponent(id)}`;
    }, note.id);
    await expect(card).toHaveClass(/is-located/);
    // 未找到目标：清晰提示
    await page.evaluate(() => {
      location.hash = '#/note/missing-note-id';
    });
    await expect(page.locator('.toast')).toContainText(COPY.noteNotFound);
    expect(errors).toEqual([]);
  });

  test('新安装首屏为浅色且方向明确；已有明暗偏好首帧不跳变；空态显示真实统计', async ({ browser }) => {
    // 1) 新安装 + 系统深色：默认仍为浅色，首屏有明确引导
    const fresh = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
    const page = await fresh.newPage();
    const resp = await page.goto('/');
    expect(resp?.ok()).toBeTruthy();
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('light');
    await waitReady(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('.empty-state')).toContainText(COPY.emptyFirst);
    await expect(page.locator('.empty-state')).toContainText(COPY.emptyFirstHint);
    const sidebar = page.locator('.sidebar');
    const statsText = (await sidebar.innerText()).replace(/\s+/g, ' ');
    expect(statsText).toContain(`0 ${COPY.statCards}`);
    expect(statsText).toContain(`0 ${COPY.tagsTitle}`);
    expect(statsText).toContain(`0 ${COPY.statDays}`);
    // 唯一一条笔记删进回收站后，空态给出真实数量并可跳到回收站
    await sendNote(page, '待删除的笔记');
    const [note] = await storedNotes(page);
    await menuAction(page, note!, COPY.deleteNote);
    await expect(page.locator('.toast')).toContainText(COPY.movedToTrash);
    await expect(page.locator('.empty-state')).toContainText('回收站里还有 1 条');
    await page.getByRole('button', { name: COPY.trashLink }).click();
    await expect.poll(() => page.evaluate(() => location.hash)).toContain('#/trash');
    await fresh.close();

    // 2) 已有深色偏好：html 在首帧脚本就带上 data-theme=dark，不先闪浅色
    const dark = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
    await dark.addInitScript(() => {
      try {
        localStorage.setItem('note.theme', 'dark');
      } catch {
        /* ignore */
      }
    });
    const dpage = await dark.newPage();
    const dresp = await dpage.goto('/');
    expect(dresp?.ok()).toBeTruthy();
    expect(await dpage.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
    await waitReady(dpage);
    await expect(dpage.locator('html')).toHaveAttribute('data-theme', 'dark');
    await dark.close();
  });

  test('图片替代文本与统一文案：缩略图、原图查看器 alt 来自 COPY，限额提示与输入台一致', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await composer.click();
    await page.keyboard.type('带图片的笔记');
    await page.locator('input[type="file"]').setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PNG_1PX });
    await expect(page.locator('.composer img')).toHaveAttribute('alt', COPY.imageAlt);
    await page.locator('.composer-send').click();
    const thumb = page.locator('.attachment-thumb').first();
    await expect(thumb).toHaveAttribute('aria-label', COPY.imageViewerLabel);
    await expect(thumb.locator('img')).toHaveAttribute('alt', COPY.imageAlt);
    await thumb.click();
    const dialog = page.getByRole('dialog', { name: COPY.imageViewerLabel });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('img')).toHaveAttribute('alt', COPY.imageAlt);
    await expect(dialog.getByRole('button', { name: COPY.imageLightboxClose })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(thumb).toBeFocused();

    // 正文超限：笔记编辑与输入台使用同一套限额文案
    await page.locator('.memo-item .memo-body').first().dblclick();
    const editor = page.locator(EDITOR);
    await expect(editor).toBeVisible();
    await editor.click();
    await editor.press(process.platform === 'darwin' ? 'Meta+a' : 'Control+a');
    await page.keyboard.insertText('字'.repeat(10_001));
    await expect(page.locator('.memo-edit-bar [role="alert"]')).toHaveText('正文最多 10000 字，当前 10001 字。');
    expect(errors).toEqual([]);
  });

  test('原图查看器铺满视口并参考微信样式：多图切换 / 缩放 / 旋转 / 还原', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await composer.click();
    await page.keyboard.type('两张图片的笔记');
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG_1PX });
    await fileInput.setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: PNG_1PX });
    await page.locator('.composer-send').click();
    const thumb = page.locator('.attachment-thumb').first();
    await thumb.hover();
    await thumb.click();
    const dialog = page.getByRole('dialog', { name: COPY.imageViewerLabel });
    await expect(dialog).toBeVisible();
    // 弹层挂在 body 上并覆盖整个视口：不会被笔记 hover 的 transform 困在笔记盒子里
    expect(await dialog.evaluate((el) => el.parentElement === document.body)).toBe(true);
    const box = await dialog.boundingBox();
    expect(box).toEqual({ x: 0, y: 0, width: 1440, height: 900 });
    expect(await dialog.locator('.lightbox-count').textContent()).toBe('1 / 2');

    // 多图切换：按钮与键盘方向键
    await dialog.getByRole('button', { name: COPY.imageViewerNext }).click();
    expect(await dialog.locator('.lightbox-count').textContent()).toBe('2 / 2');
    await page.keyboard.press('ArrowLeft');
    expect(await dialog.locator('.lightbox-count').textContent()).toBe('1 / 2');

    // 底部工具条：缩放 / 旋转 / 还原
    const zoomLabel = dialog.locator('.lightbox-zoom');
    await expect(zoomLabel).toHaveText('100%');
    await dialog.getByRole('button', { name: COPY.imageViewerZoomIn }).click();
    await expect(zoomLabel).toHaveText('150%');
    await dialog.getByRole('button', { name: COPY.imageViewerRotate }).click();
    await expect(dialog.locator('.lightbox-img')).toHaveAttribute('style', /rotate\(90deg\)/);
    await dialog.getByRole('button', { name: COPY.imageViewerReset }).click();
    await expect(zoomLabel).toHaveText('100%');
    await expect(dialog.locator('.lightbox-img')).toHaveAttribute('style', /rotate\(0deg\)/);

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(thumb).toBeFocused();
    expect(errors).toEqual([]);
  });

});

test.describe('移动端触控与布局', () => {
  async function openMobile(browser: Browser, width: number, height: number): Promise<Page> {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await waitReady(page);
    return page;
  }

  for (const [width, height] of [
    [390, 844],
    [320, 568],
  ] as const) {
    test(`${width}px：工具与发送按钮 ≥44px、不横向裁切，编辑栏与格式条可完整保存`, async ({ browser }) => {
      const page = await openMobile(browser, width, height);
      const errors = trackErrors(page);
      const tools = page.locator('.composer-tools .composer-tool');
      const toolSizes = await measure(tools);
      expect(toolSizes.length).toBeGreaterThanOrEqual(6);
      for (const s of toolSizes) {
        expect(s.w).toBeGreaterThanOrEqual(44);
        expect(s.h).toBeGreaterThanOrEqual(44);
      }
      const sendBox = await page.locator('.composer-send').boundingBox();
      expect(Math.round(sendBox!.width)).toBeGreaterThanOrEqual(44);
      expect(Math.round(sendBox!.height)).toBeGreaterThanOrEqual(44);
      // 输入台与工具行不超出视口
      const overflow = await page.evaluate(() => ({
        doc: document.documentElement.scrollWidth - window.innerWidth,
        composer: document.querySelector('.composer')!.getBoundingClientRect().right - window.innerWidth,
      }));
      expect(overflow.doc).toBeLessThanOrEqual(0);
      expect(overflow.composer).toBeLessThanOrEqual(0);

      await sendNote(page, '移动端编辑测试笔记');
      const card = page.locator('.memo-item').first();
      const moreBox = await card.locator('.memo-more').boundingBox();
      expect(Math.round(moreBox!.width)).toBeGreaterThanOrEqual(44);
      expect(Math.round(moreBox!.height)).toBeGreaterThanOrEqual(44);

      await card.locator('.memo-body').dblclick();
      const editor = page.locator(EDITOR);
      await expect(editor).toBeVisible();
      const barButtons = await measure(page.locator('.memo-edit-bar .composer-tool'));
      expect(barButtons).toHaveLength(6);
      for (const s of barButtons) {
        expect(s.w).toBeGreaterThanOrEqual(44);
        expect(s.h).toBeGreaterThanOrEqual(44);
      }
      await page.locator('.memo-edit-bar').getByRole('button', { name: COPY.composerFormat }).click();
      const fmt = page.locator('.rich-format-bar');
      await expect(fmt).toBeVisible();
      const fmtButtons = await measure(fmt.locator('button'));
      expect(fmtButtons.length).toBeGreaterThanOrEqual(5);
      for (const s of fmtButtons) {
        expect(s.w).toBeGreaterThanOrEqual(44);
        expect(s.h).toBeGreaterThanOrEqual(44);
      }
      const saveBtn = await page.getByRole('button', { name: COPY.save }).boundingBox();
      expect(Math.round(saveBtn!.height)).toBeGreaterThanOrEqual(44);
      const layout = await page.evaluate(() => {
        const bar = document.querySelector('.memo-edit-bar')!.getBoundingClientRect();
        const fmtEl = document.querySelector('.rich-format-bar')!.getBoundingClientRect();
        const editorEl = document.querySelector('[aria-label="编辑笔记"]')!.getBoundingClientRect();
        return {
          docOverflow: document.documentElement.scrollWidth - window.innerWidth,
          barRight: bar.right - window.innerWidth,
          fmtRight: fmtEl.right - window.innerWidth,
          editorRight: editorEl.right - window.innerWidth,
          saveLeft: document.querySelector('.memo-edit-actions .composer-submit')!.getBoundingClientRect().left,
        };
      });
      expect(layout.docOverflow).toBeLessThanOrEqual(0);
      expect(layout.barRight).toBeLessThanOrEqual(0);
      expect(layout.fmtRight).toBeLessThanOrEqual(0);
      expect(layout.editorRight).toBeLessThanOrEqual(0);
      expect(layout.saveLeft).toBeGreaterThanOrEqual(0);
      await page.getByRole('button', { name: COPY.save }).click();
      await expect(editor).toHaveCount(0);
      await expect(card.locator('.memo-body')).toContainText('移动端编辑测试笔记');
      expect(errors).toEqual([]);
    });
  }

  test('390px：原图可关闭（按钮 ≥44px），Esc 关闭并归还焦点', async ({ browser }) => {
    const page = await openMobile(browser, 390, 844);
    const composer = page.locator(COMPOSER);
    await composer.click();
    await page.keyboard.type('移动端图片');
    await page.locator('input[type="file"]').setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PNG_1PX });
    await expect(page.locator('.composer-tools')).toBeVisible();
    await expect(page.locator('.composer img')).toBeVisible();
    await page.locator('.composer-send').click();
    const thumb = page.locator('.attachment-thumb').first();
    await thumb.click();
    const dialog = page.getByRole('dialog', { name: COPY.imageViewerLabel });
    await expect(dialog).toBeVisible();
    const closeBtn = dialog.getByRole('button', { name: COPY.imageLightboxClose });
    const closeBox = await closeBtn.boundingBox();
    expect(Math.round(closeBox!.width)).toBeGreaterThanOrEqual(44);
    expect(Math.round(closeBox!.height)).toBeGreaterThanOrEqual(44);
    expect(closeBox!.x).toBeGreaterThanOrEqual(0);
    expect(closeBox!.x + closeBox!.width).toBeLessThanOrEqual(390);
    // 点击关闭按钮关闭
    await closeBtn.click();
    await expect(dialog).toHaveCount(0);
    await expect(thumb).toBeFocused();
    // 再次打开，用 Esc 关闭并归还焦点
    await thumb.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(thumb).toBeFocused();
  });

  test('双击笔记任意非按钮区域都能进入编辑，按钮/标签仍保持原动作', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '双击整卡进入编辑 #回顾素材');
    const card = page.locator('.memo-item').first();
    const editor = page.locator(EDITOR);

    // 双击顶部时间区域
    await card.locator('.memo-meta time').dispatchEvent('dblclick');
    await expect(editor).toBeVisible();
    await page.getByRole('button', { name: COPY.cancel }).click();
    await expect(editor).toHaveCount(0);

    // 双击笔记自身（空白内边距）
    await card.dispatchEvent('dblclick');
    await expect(editor).toBeVisible();
    await page.getByRole('button', { name: COPY.cancel }).click();
    await expect(editor).toHaveCount(0);

    // 双击菜单按钮不触发编辑
    await card.locator('.memo-more').dispatchEvent('dblclick');
    await expect(editor).toHaveCount(0);
    await page.keyboard.press('Escape');
    expect(errors).toEqual([]);
  });

  test('标签页输入台把当前标签像笔记一样写在正文里：#标签 着色、可直接编辑、仅标签不可发送', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await sendNote(page, '标签页输入台测试 #回顾素材');
    await page.evaluate(() => {
      location.hash = `#/tags/${encodeURIComponent('回顾素材')}`;
    });
    const composer = page.locator(COMPOSER);
    await expect(composer).toContainText('#回顾素材');
    await expect(page.locator('.composer-send')).toBeDisabled();

    // 光标移到正文末尾继续写，发出的笔记带标签
    await composer.evaluate((el) => {
      (el as HTMLElement).focus();
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    });
    await page.keyboard.type('标签页正文');
    await expect(page.locator('.composer-send')).toBeEnabled();
    await page.locator('.composer-send').click();
    await page.waitForTimeout(120);
    const notes = await storedNotes(page);
    expect(notes.some((n) => n.content.includes('#回顾素材') && n.content.includes('标签页正文'))).toBe(true);
    // 发送后输入台恢复为当前标签，仍不可空发
    await expect(page.locator(COMPOSER)).toContainText('#回顾素材');
    await expect(page.locator('.composer-send')).toBeDisabled();
    expect(errors).toEqual([]);
  });
});