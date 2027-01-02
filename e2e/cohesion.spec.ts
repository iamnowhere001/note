import { expect, test, type Browser, type Page } from '@playwright/test';
import { COPY } from '../apps/web/src/design/copy.ts';
import { feedScrollTop, scrollFeedTo, sendNote, waitReady } from './helpers.ts';

const SEARCH_KEY = process.platform === 'darwin' ? 'Meta+k' : 'Control+k';

async function openMobile(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await waitReady(page);
  return page;
}

test.describe('体验一致性（M12-02）', () => {
  test('新视图回到顶部、回到看过的笔记流恢复位置；设置开合保留原视图滚动位置', async ({ page }) => {
    await waitReady(page);
    for (let i = 0; i < 12; i++) await sendNote(page, `第 ${i + 1} 条滚动测试笔记：${'内容'.repeat(20)}`);
    await scrollFeedTo(page, 'bottom');
    const homeY = await feedScrollTop(page);
    expect(homeY).toBeGreaterThan(200);

    // 打开并关闭设置：不改变首页滚动位置
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    const dialog = page.getByRole('dialog', { name: COPY.settingsTitle });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    expect(await feedScrollTop(page)).toBe(homeY);

    // 切到其他视图：窗口回到顶部
    await page.evaluate(() => {
      location.hash = '#/stats';
    });
    await expect(page.locator('.page-title')).toHaveText(COPY.navStats);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

    // 从其他视图回到首页：笔记流恢复上次位置（M184-01；此前为重新挂载回顶）
    await page.evaluate(() => {
      location.hash = '#/';
    });
    await expect(page.locator('.page-title')).toHaveCount(0);
    await expect.poll(() => feedScrollTop(page)).toBe(homeY);
  });

  test('笔记头部星标打开双栏相关笔记弹窗，不再有内联列表或重复文字页脚', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '#读书 卡片笔记写作法：记下来只是开始，愿意回头看才算数。');
    await sendNote(page, '#读书 卡片笔记写作法：回顾让笔记之间产生联系。');
    const card = page.locator('.memo-item').first();
    await expect(card.locator('.memo-related')).toHaveCount(0);
    const spark = card.getByRole('button', { name: COPY.relatedButton });
    await expect(spark).toHaveAttribute('aria-haspopup', 'dialog');
    await spark.click();
    const dialog = page.getByRole('dialog', { name: COPY.relatedDialogTitle });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.related-pane.is-current .memo-item')).toHaveCount(1);
    await expect(dialog.locator('.related-pane.is-related .memo-item')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('搜索结果支持 ↑↓ 选择与 Enter 打开', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '苹果 香蕉 搜索键盘测试一');
    await sendNote(page, '苹果 梨 搜索键盘测试二');
    await page.keyboard.press(SEARCH_KEY);
    const input = page.locator('.search-input');
    await expect(input).toBeVisible();
    await input.fill('苹果');
    await expect(page.locator('.result-item')).toHaveCount(2);
    const active = page.locator('.result-item.is-active');
    await expect(active).toHaveCount(1);
    const first = await active.textContent();
    await input.press('ArrowDown');
    await expect(active).not.toHaveText(first ?? '');
    await input.press('Enter');
    await expect(input).toHaveCount(0);
    await expect(page.locator('.memo-item.is-located')).toHaveCount(1);
  });

  test('滚动时顶部输入框固定在顶栏下方，卡片区在输入台下方独立滚动', async ({ page }) => {
    await waitReady(page);
    for (let i = 0; i < 12; i++) await sendNote(page, `吸顶测试第 ${i + 1} 条：${'内容'.repeat(20)}`);
    const dock = page.locator('.composer-dock');
    await expect(dock).not.toHaveClass(/is-stuck/);
    await scrollFeedTo(page, 'bottom');
    await expect(dock).toHaveClass(/is-stuck/);
    const header = await page.locator('header').boundingBox();
    expect(header!.y).toBe(0);
    await expect(page.locator('header .search-trigger')).toBeInViewport();
    const box = await page.locator('.composer').boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
    expect(box!.y).toBeLessThan(header!.y + header!.height + 40);
    expect(box!.y + box!.height).toBeLessThan(900);
    // 卡片区容器从输入台下缘开始，不顶到页面顶部
    const feedTop = await page.locator('.feed-scroll').evaluate((el) => el.getBoundingClientRect().top);
    expect(feedTop).toBeGreaterThanOrEqual(box!.y + box!.height - 1);
    await scrollFeedTo(page, 'top');
    await expect(dock).not.toHaveClass(/is-stuck/);
  });

  test('全部笔记顶栏显示「全部笔记」页题，进入标签页切换为面包屑', async ({ page }) => {
    await waitReady(page);
    const title = page.locator('.top-title');
    await expect(title).toHaveText(COPY.navAll);
    await expect(title).toBeVisible();
    await sendNote(page, '#读书 顶栏页题测试');
    await expect(title).toBeVisible();
    await page.evaluate(() => {
      location.hash = `#/tags/${encodeURIComponent('读书')}`;
    });
    await expect(page.locator('.top-title')).toHaveCount(0);
    await expect(page.locator('.top-crumbs:visible')).toBeVisible();
    await expect(page.locator('.composer-dock')).toBeVisible();
    // 标签页滚动后：顶栏面包屑与搜索框仍吸顶可见，输入台贴在顶栏下方
    await sendNote(page, '#读书 标签页滚动时顶栏吸顶测试：' + '内容'.repeat(20));
    for (let i = 0; i < 10; i++) await sendNote(page, `#读书 标签页滚动第 ${i + 1} 条：` + '内容'.repeat(20));
    await scrollFeedTo(page, 'bottom');
    const header = await page.locator('header').boundingBox();
    expect(header!.y).toBe(0);
    await expect(page.locator('.top-crumbs:visible')).toBeInViewport();
    await expect(page.locator('header .search-trigger')).toBeInViewport();
    const box = await page.locator('.composer').boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
    expect(box!.y).toBeLessThan(header!.y + header!.height + 40);
  });

  test('笔记编辑态底栏与输入台一致：左侧格式工具栏，右侧字数、取消与方形图标保存键', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '编辑态底栏测试笔记');
    const card = page.locator('.memo-item').first();
    await card.locator('.memo-body').dblclick();
    const bar = card.locator('.memo-edit-bar');
    const tools = bar.locator('.composer-tools .composer-tool');
    await expect(tools).toHaveCount(6);
    for (const name of [
      COPY.composerAddTag,
      COPY.composerAddImage,
      COPY.composerFormat,
      COPY.composerBulletList,
      COPY.composerOrderedList,
      COPY.composerMention,
    ]) {
      await expect(bar.getByRole('button', { name })).toBeVisible();
    }
    await bar.getByRole('button', { name: COPY.composerFormat }).click();
    await expect(card.locator('.rich-format-bar')).toBeVisible();
    const send = bar.getByRole('button', { name: COPY.save });
    await expect(send).toHaveClass(/memo-edit-send/);
    await expect(send).toHaveText('');
    await expect(send.locator('svg')).toHaveCount(1);
    await send.click();
    await expect(card.locator('.memo-edit-bar')).toHaveCount(0);
    await expect(card.locator('.memo-body')).toContainText('编辑态底栏测试笔记');
  });

  test('主行动键统一主题色：输入台「记下」为圆形图标键，编辑态「保存」为同图标方形键', async ({ page }) => {
    await waitReady(page);
    const composer = page.locator('.composer [aria-label="笔记内容"][contenteditable]');
    await composer.click();
    await composer.fill('主行动键样式测试笔记');
    await composer.press('Escape');
    const accent = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.color = 'var(--accent)';
      document.body.appendChild(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });

    const pill = page.locator('.composer-send');
    await expect(pill).toHaveCSS('background-color', accent);
    await expect(pill).toHaveText('');
    await expect(pill).toHaveAttribute('aria-label', COPY.send);
    await expect(pill.locator('svg')).toHaveCount(1);
    const pillBox = (await pill.boundingBox())!;
    expect(Math.abs(pillBox.width - pillBox.height)).toBeLessThanOrEqual(1);

    // 发送后内联格式条一并收起（与共享输入壳改造前一致）
    await page.locator('.composer').getByRole('button', { name: COPY.composerFormat }).click();
    await expect(page.locator('.composer .rich-format-bar')).toBeVisible();
    await pill.click();
    await expect(page.locator('.composer .rich-format-bar')).toHaveCount(0);
    const card = page.locator('.memo-item').first();
    await card.locator('.memo-body').dblclick();
    const square = card.locator('.memo-edit-send');
    await expect(square).toBeVisible();
    await expect(square).toHaveCSS('background-color', accent);
    await expect(square).toHaveText('');
    await expect(square.locator('svg')).toHaveCount(1);
    const squareBox = (await square.boundingBox())!;
    expect(Math.abs(squareBox.width - squareBox.height)).toBeLessThanOrEqual(1);
  });

  test('390px：滚动时输入台贴在顶栏下方，不被顶栏或笔记遮挡', async ({ browser }) => {
    const page = await openMobile(browser);
    for (let i = 0; i < 8; i++) await sendNote(page, `移动吸顶第 ${i + 1} 条：${'内容'.repeat(20)}`);
    await scrollFeedTo(page, 'bottom');
    const dock = page.locator('.composer-dock');
    await expect(dock).toHaveClass(/is-stuck/);
    const header = await page.locator('header').boundingBox();
    const box = await page.locator('.composer').boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
    expect(box!.y).toBeLessThan(header!.y + header!.height + 40);
    expect(box!.y + box!.height).toBeLessThan(844);
  });

  test('390px：设置滚动后标题与关闭按钮保持可见；侧栏导航 ≥44px 且可关闭', async ({ browser }) => {
    const page = await openMobile(browser);
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    const dialog = page.getByRole('dialog', { name: COPY.settingsTitle });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: COPY.settingsSecGeneral, exact: true }).click();
    const navHeights = await dialog
      .locator('.settings-nav-item')
      .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
    for (const h of navHeights) expect(h).toBeGreaterThanOrEqual(44);
    await dialog.locator('.settings-pane').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    const close = dialog.getByRole('button', { name: COPY.settingsClose });
    await expect(close).toBeInViewport();
    const box = await close.boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);
    await close.click();
    await expect(dialog).toHaveCount(0);

    await page.getByRole('button', { name: COPY.navOpen }).click();
    const navItems = page.locator('.sidebar .nav-item');
    await expect(navItems.first()).toBeVisible();
    const heights = await navItems.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
    for (const h of heights) expect(h).toBeGreaterThanOrEqual(44);
    await page.locator('.sidebar').getByRole('button', { name: COPY.close }).click();
    await expect(page.locator('.sidebar')).toHaveAttribute('inert', '');
  });
});
