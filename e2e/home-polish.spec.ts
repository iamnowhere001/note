import { expect, test, type Browser, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { SEND_KEY, sendNote, trackErrors, waitReady } from './helpers.ts';

const COMPOSER = '[aria-label="笔记内容"][contenteditable]';
const EDITOR = '[aria-label="编辑笔记"][contenteditable]';
const PNG_1PX =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lV3oWQAAAABJRU5ErkJggg==';

async function openMobile(browser: Browser, width: number, height: number): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await waitReady(page);
  return page;
}

/** 构造一枚 1px PNG 的 DataTransfer（用于模拟粘贴 / 拖入图片） */
function makePngTransfer(page: Page, name = 'dot.png') {
  return page.evaluateHandle(
    ({ b64, fileName }) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const file = new File([bytes], fileName, { type: 'image/png' });
      const dt = new DataTransfer();
      dt.items.add(file);
      return dt;
    },
    { b64: PNG_1PX, fileName: name },
  );
}

async function pasteImage(page: Page, selector: string) {
  await page.evaluate(
    ({ b64, target }) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const file = new File([bytes], 'paste.png', { type: 'image/png' });
      const dt = new DataTransfer();
      dt.items.add(file);
      const el = document.querySelector(target);
      if (!el) throw new Error(`missing paste target: ${target}`);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    },
    { b64: PNG_1PX, target: selector },
  );
}

async function seedScrollable(page: Page): Promise<void> {
  for (let i = 0; i < 10; i++) await sendNote(page, `第 ${i + 1} 条滚动测试笔记：${'内容'.repeat(30)}`);
}

test.describe('主页面核心体验细节（M50-01）', () => {
  for (const [width, height, maxComposerHeight] of [
    [390, 844, 136],
    [360, 780, 136],
    [320, 568, 180],
  ] as const) {
    test(`${width}px：正文与发送同排、工具行独立且高度受控，工具全部 ≥44px`, async ({ browser }) => {
      const page = await openMobile(browser, width, height);
      const errors = trackErrors(page);
      const m = await page.evaluate(() => {
        const box = (sel: string) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, right: r.right };
        };
        return {
          composer: box('.composer'),
          editor: box('.composer .rich-editor-wrap'),
          send: box('.composer-send'),
          toolsBox: box('.composer-tools'),
          tools: [...document.querySelectorAll('.composer-tools .composer-tool')].map((el) => {
            const r = el.getBoundingClientRect();
            return { w: Math.round(r.width), h: Math.round(r.height) };
          }),
          docOverflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(m.composer!.h).toBeLessThanOrEqual(maxComposerHeight);
      // 发送键在正文右侧且与正文底边对齐，整体位于工具行上方
      expect(m.send!.x).toBeGreaterThanOrEqual(m.editor!.x + m.editor!.w);
      expect(Math.abs(m.send!.bottom - m.editor!.bottom)).toBeLessThanOrEqual(2);
      expect(m.send!.bottom).toBeLessThanOrEqual(m.toolsBox!.y);
      expect(m.tools).toHaveLength(7);
      for (const t of m.tools) {
        expect(t.w).toBeGreaterThanOrEqual(44);
        expect(t.h).toBeGreaterThanOrEqual(44);
      }
      expect(m.docOverflow).toBeLessThanOrEqual(0);
      expect(m.composer!.right).toBeLessThanOrEqual(width);
      // 窄屏不显示桌面键帽
      await expect(page.locator('.composer-kbd')).toBeHidden();
      expect(errors).toEqual([]);
    });
  }

  test('主输入台支持粘贴与拖入图片：出现待发送缩略图、可移除、可与正文一起发送', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    const composer = page.locator(COMPOSER);
    await composer.click();
    await composer.fill('粘贴图片测试');

    await pasteImage(page, COMPOSER);
    await expect(page.locator('.composer img')).toHaveCount(1);
    await expect(page.locator('.composer img')).toHaveAttribute('alt', COPY.imageAlt);
    await expect(page.locator('.composer-send')).toBeEnabled();
    // 粘贴图片不应把图片当成文字塞进正文
    await expect(composer).toHaveText('粘贴图片测试');

    // 拖入第二张图片：先出现遮罩提示，松手后加入待发送区
    const dt = await makePngTransfer(page, 'drop.png');
    const section = page.locator('.composer');
    await section.dispatchEvent('dragover', { dataTransfer: dt });
    await expect(page.locator('.capture-drop-overlay')).toBeVisible();
    await expect(page.locator('.capture-drop-overlay')).toHaveText(COPY.composerDropImage);
    await section.dispatchEvent('drop', { dataTransfer: dt });
    await expect(page.locator('.capture-drop-overlay')).toHaveCount(0);
    await expect(page.locator('.composer img')).toHaveCount(2);

    // 移除一条后只发剩下的一条
    await page.locator('.composer').getByRole('button', { name: COPY.composerRemoveImage }).first().click();
    await expect(page.locator('.composer img')).toHaveCount(1);
    await page.locator('.composer-send').click();
    await expect(page.locator('.memo-item').first().locator('.attachment-thumb')).toHaveCount(1);
    await expect(page.locator('.memo-item').first().locator('.memo-body')).toContainText('粘贴图片测试');

    // 笔记编辑态同样可以粘贴补图，保存后两张图都在
    const card = page.locator('.memo-item').first();
    await card.locator('.memo-body').dblclick();
    await expect(page.locator(EDITOR)).toBeVisible();
    await pasteImage(page, EDITOR);
    await expect(card.locator('img')).toHaveCount(2);
    await page.getByRole('button', { name: COPY.save }).click();
    await expect(card.locator('.attachment-thumb')).toHaveCount(2);
    expect(errors).toEqual([]);
  });

  test('桌面键帽随平台显示，字数带单位', async ({ page }) => {
    await waitReady(page);
    const mod = await page.evaluate(() => (/Mac|iPhone|iPad|iPod/i.test(navigator.platform) ? '⌘' : 'Ctrl'));
    await expect(page.locator('.search-trigger .kbd')).toHaveText(`${mod}K`);
    await expect(page.locator('.composer-kbd')).toHaveText(`${mod}↵`);
    await expect(page.locator('.composer-send')).toHaveAttribute('title', `${mod} Enter 记下 · Enter 换行`);
    await page.locator(COMPOSER).click();
    await page.keyboard.type('十二个字测试文案一二');
    await expect(page.locator('.composer-actions .tabular')).toHaveText('10 字');
    await expect(page.locator('.composer-actions .tabular')).toHaveAttribute('aria-label', '已输入 10 字');
  });

  test('滚到下方记下新笔记：自动回到顶部并看到墨迹未干的新卡', async ({ page }) => {
    const errors = trackErrors(page);
    await waitReady(page);
    await seedScrollable(page);
    await page.evaluate(() => window.scrollTo(0, 700));
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBeGreaterThan(500);

    const composer = page.locator(COMPOSER);
    await composer.click();
    await composer.fill('滚到下方记下的新笔记');
    await composer.press(SEND_KEY);
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(0);
    const fresh = page.locator('.memo-item.is-fresh');
    await expect(fresh).toHaveCount(1);
    await expect(fresh).toContainText('滚到下方记下的新笔记');
    await expect(fresh).toBeInViewport();
    expect(errors).toEqual([]);
  });

  test('长列表回到顶部按钮：滚动后出现、点击回顶、再次点击当前导航也回顶', async ({ page }) => {
    await waitReady(page);
    await seedScrollable(page);
    await expect(page.locator('.back-top')).toHaveCount(0);

    await page.evaluate(() => window.scrollTo(0, 900));
    const backTop = page.locator('.back-top');
    await expect(backTop).toBeVisible();
    await expect(backTop).toHaveAttribute('aria-label', COPY.backTop);
    await backTop.click();
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(0);
    await expect(page.locator('.back-top')).toHaveCount(0);

    // 再次点击当前已激活的侧栏品牌名：回到顶部（不切换视图）
    await page.evaluate(() => window.scrollTo(0, 900));
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBeGreaterThan(700);
    await page.locator('aside .brand-word').click();
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(0);
    await expect(page.locator('.memo-item')).not.toHaveCount(0);
  });
});