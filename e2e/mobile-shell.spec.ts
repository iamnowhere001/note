import { expect, test, type Page } from '@playwright/test';
import { trackErrors } from './helpers.ts';

/**
 * Android 手机壳（M185-04）：html[data-platform='android'] 在首帧前写入模拟 Android WebView，
 * 数据层仍走浏览器 OPFS SQLite 真实存储（不 mock 笔记库），覆盖底部输入坞 / 全屏输入面板 / 返回键栈 / 抽屉 / 长按多选 / 回看 chips。
 */
async function markAndroid(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const mark = (): boolean => {
      if (!document.documentElement) return false;
      document.documentElement.dataset.platform = 'android';
      return true;
    };
    if (!mark()) {
      const obs = new MutationObserver(() => {
        if (mark()) obs.disconnect();
      });
      obs.observe(document, { childList: true, subtree: true });
    }
  });
}

async function openAndroid(page: Page, width = 390, height = 844): Promise<string[]> {
  const errors = trackErrors(page);
  await page.setViewportSize({ width, height });
  await markAndroid(page);
  await page.goto('/');
  await waitShellReady(page);
  return errors;
}

async function waitShellReady(page: Page): Promise<void> {
  await page.locator('.mobile-dock').waitFor({ state: 'visible', timeout: 20_000 });
  await page.waitForFunction(() => document.documentElement.dataset.noteStore === 'sqlite', undefined, {
    timeout: 20_000,
  });
}

function sheet(page: Page) {
  return page.getByRole('dialog', { name: '写一条' });
}

function sheetEditor(page: Page) {
  return sheet(page).locator('[aria-label="笔记内容"][contenteditable]');
}

async function writeNote(page: Page, text: string): Promise<void> {
  await page.locator('.mobile-dock').click();
  await expect(sheet(page)).toBeVisible();
  const editor = sheetEditor(page);
  await editor.fill(text);
  await sheet(page).getByRole('button', { name: '记下' }).click();
  await page.waitForTimeout(80);
}

async function back(page: Page): Promise<string> {
  return page.evaluate(() => window.__noteHandleBack?.() ?? 'exit');
}

test.describe('Android 手机壳：底部输入坞 + 全屏输入面板', () => {
  test('入射廊 → 写一条 → 发送后保持展开连续发 → 完成回列表见新卡；草稿摘要在坞上可见且可恢复', async ({ page }) => {
    const errors = await openAndroid(page);
    const dock = page.locator('.mobile-dock');
    await expect(dock).toContainText('写点什么…');
    // 坞高写回 --compose-dock-h，滚动区底部留白跟随
    const dockVar = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--compose-dock-h'),
    );
    expect(parseInt(dockVar, 10)).toBeGreaterThan(40);

    await dock.click();
    await expect(sheet(page)).toBeVisible();
    const editor = sheetEditor(page);
    await expect(editor).toBeFocused();
    await editor.fill('安卓第一条：底部输入坞打开面板');
    await sheet(page).getByRole('button', { name: '记下' }).click();
    // 面板保持展开，可连续记；草稿已清空
    await expect(sheet(page)).toBeVisible();
    await editor.fill('安卓第二条：连续记录不打断 #安卓');
    await editor.press('Control+Enter');
    await page.waitForTimeout(300);
    await sheet(page).getByRole('button', { name: '完成' }).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.locator('.memo-item').first()).toContainText('安卓第二条');
    await expect(page.locator('.memo-item')).toHaveCount(2);

    // 写一半点「完成」：草稿落 note.draft.main，坞上显示「继续写：…」，再打开恢复
    await page.locator('.mobile-dock').click();
    await sheetEditor(page).fill('写到一半的草稿');
    await page.waitForTimeout(450);
    await sheet(page).getByRole('button', { name: '完成' }).click();
    await expect(page.locator('.mobile-dock')).toContainText('继续写：写到一半的草稿');
    expect(await page.evaluate(() => localStorage.getItem('note.draft.main'))).toContain('写到一半的草稿');
    await page.locator('.mobile-dock').click();
    await expect(sheetEditor(page)).toContainText('写到一半的草稿');
    await sheet(page).getByRole('button', { name: '完成' }).click();
    expect(errors).toEqual([]);
  });

  test('标签页同样用底部输入坞：默认带 #当前标签，草稿与首页隔离', async ({ page }) => {
    const errors = await openAndroid(page);
    await writeNote(page, '给标签页用的第一条 #安卓');
    await sheet(page).getByRole('button', { name: '完成' }).click();
    await page.evaluate(() => {
      location.hash = '#/tags/安卓';
    });
    await expect(page.locator('.feed-view .mobile-dock')).toBeVisible();
    // 标签页没有顶部输入台（Android 壳）
    await expect(page.locator('.composer-dock')).toHaveCount(0);
    await page.locator('.feed-view .mobile-dock').click();
    const editor = sheetEditor(page);
    await expect(editor).toContainText('#安卓');
    await editor.press('End');
    await editor.pressSequentially(' 标签页里补一条');
    await sheet(page).getByRole('button', { name: '记下' }).click();
    await page.waitForTimeout(200);
    await sheet(page).getByRole('button', { name: '完成' }).click();
    await expect(page.locator('.memo-item').first()).toContainText('标签页里补一条');
    expect(errors).toEqual([]);
  });

  test('返回键逐级：面板 → 卡片编辑 → 抽屉 → 设置 → 子路由 → 首页 exit', async ({ page }) => {
    const errors = await openAndroid(page);
    await writeNote(page, '返回键测试卡');
    // 1) 面板
    await expect(sheet(page)).toBeVisible();
    expect(await back(page)).toBe('handled');
    await expect(sheet(page)).toHaveCount(0);

    // 2) 卡片编辑中：返回取消编辑
    const item = page.locator('.memo-item').first();
    await item.locator('.memo-content').dblclick();
    await expect(item.locator('[aria-label="编辑笔记"]')).toBeVisible();
    expect(await back(page)).toBe('handled');
    await expect(item.locator('[aria-label="编辑笔记"]')).toHaveCount(0);
    await expect(item).toContainText('返回键测试卡');

    // 3) 抽屉
    await page.getByRole('button', { name: '打开导航' }).click();
    await expect(page.locator('.sidebar')).toHaveClass(/translate-x-0/);
    expect(await back(page)).toBe('handled');
    await expect(page.locator('.sidebar')).toHaveClass(/-translate-x-full/);

    // 4) 抽屉底部整行「设置」→ 设置弹层 → 返回关闭
    await page.getByRole('button', { name: '打开导航' }).click();
    await page.locator('.side-settings-row').click();
    const settings = page.getByRole('dialog', { name: '设置' });
    await expect(settings).toBeVisible();
    expect(await back(page)).toBe('handled');
    await expect(settings).toHaveCount(0);

    // 5) 非首页子路由 → 回首页
    await page.evaluate(() => {
      location.hash = '#/stats';
    });
    await expect(page.locator('.feed-shell')).toHaveCount(0);
    expect(await back(page)).toBe('handled');
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.locator('.mobile-dock')).toBeVisible();

    // 6) 首页根 → exit
    expect(await back(page)).toBe('exit');
    expect(errors).toEqual([]);
  });

  test('抽屉行高 ≥44px；长按卡片进入多选；回看 chips 三个入口与设置可关', async ({ page }) => {
    const errors = await openAndroid(page);
    await writeNote(page, '长按与回看 chips 测试');
    await sheet(page).getByRole('button', { name: '完成' }).click();

    // 抽屉行高
    await page.getByRole('button', { name: '打开导航' }).click();
    const rowHeights = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.sidebar .nav-item, .sidebar .side-settings-row')].map((el) =>
        Math.round(el.getBoundingClientRect().height),
      ),
    );
    expect(rowHeights.length).toBeGreaterThan(0);
    for (const h of rowHeights) expect(h).toBeGreaterThanOrEqual(44);
    await page.locator('.sidebar .scrim-in, .scrim-in').first().click();

    // 回看 chips：每日回顾 / 随机漫步可见
    await expect(page.locator('.recap-chips')).toContainText('每日回顾');
    await expect(page.locator('.recap-chips')).toContainText('随机漫步');

    // 长按卡片进多选并勾中该条
    await page.evaluate(() => {
      const li = document.querySelector('.memo-item');
      if (!li) throw new Error('missing memo');
      const init = { bubbles: true, pointerType: 'touch', pointerId: 7, clientX: 60, clientY: 260 };
      li.dispatchEvent(new PointerEvent('pointerdown', init));
    });
    await page.waitForTimeout(560);
    await page.evaluate(() => {
      const li = document.querySelector('.memo-item');
      init0(li);
      function init0(target: Element | null): void {
        target?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', pointerId: 7 }));
      }
    });
    await expect(page.locator('.note-select-head, .tag-select-head, [class*="select-head"]').first()).toBeVisible();
    await expect(page.locator('.memo-item').first()).toHaveClass(/is-selecting/);
    await expect(page.locator('.memo-item').first().locator('[role="checkbox"]')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    // 返回退出多选
    expect(await back(page)).toBe('handled');
    await expect(page.locator('.memo-item').first()).not.toHaveClass(/is-selecting/);

    // 设置可关回看 chips
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    const toggle = page.getByRole('switch', { name: '首页回看入口' });
    await toggle.scrollIntoViewIfNeeded();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(await back(page)).toBe('handled');
    await expect(page.locator('.recap-chips')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('回顾页今日一问「去输入台写」→ 回首页自动展开面板并预填', async ({ page }) => {
    const errors = await openAndroid(page);
    await writeNote(page, '给问句信箱的种子卡');
    await sheet(page).getByRole('button', { name: '完成' }).click();
    await page.evaluate(() => {
      location.hash = '#/review';
    });
    const inbox = page.locator('.question-inbox');
    await expect(inbox).toBeVisible();
    await inbox.locator('.inbox-toggle').click();
    await inbox.locator('.inbox-question').first().click();
    await inbox.getByRole('button', { name: '去输入台写' }).click();
    await expect(sheet(page)).toBeVisible();
    await expect(sheetEditor(page)).toContainText('？');
    await expect(page).toHaveURL(/#\/$/);
    expect(errors).toEqual([]);
  });

  test('连写 20 条后立刻刷新重开全在；跨年「那年今日」chip 可达', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-06-15T09:30:00') });
    const errors = await openAndroid(page);
    await writeNote(page, '批量第 1 条 #批量');
    const editor = sheetEditor(page);
    for (let i = 2; i <= 20; i += 1) {
      await editor.fill(`批量第 ${i} 条 #批量`);
      await editor.press('Control+Enter');
      await page.waitForTimeout(30);
    }
    await sheet(page).getByRole('button', { name: '完成' }).click();
    await expect(page.locator('.memo-item')).toHaveCount(20);

    // 立即刷新（杀进程重开）：数据仍在
    await page.clock.setFixedTime(new Date('2027-06-15T09:30:00'));
    await page.reload();
    await waitShellReady(page);
    await expect(page.locator('.memo-item')).toHaveCount(20);
    const chipTexts = await page.locator('.recap-chip').allTextContents();
    expect(chipTexts.join('|')).toContain('每日回顾');
    expect(chipTexts.join('|')).toContain('随机漫步');
    expect(chipTexts.join('|')).toContain('那年今日');
    expect(errors).toEqual([]);
  });

  test('390 / 412 / 430 三档宽度无横向溢出', async ({ page }) => {
    for (const width of [390, 412, 430]) {
      await openAndroid(page, width, 844);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `width ${width}`).toBeLessThanOrEqual(0);
      await page.locator('.mobile-dock').click();
      const sheetOverflow = await page.evaluate(() => {
        const el = document.querySelector<HTMLElement>('.mobile-sheet');
        return el ? el.scrollWidth - el.clientWidth : -1;
      });
      expect(sheetOverflow, `sheet ${width}`).toBeLessThanOrEqual(0);
      await sheet(page).getByRole('button', { name: '完成' }).click();
      await page.context().clearCookies();
    }
  });

  test('浏览器（PWA）390 宽保持顶部输入台：不出现底部输入坞（只改 Android 壳）', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.locator('.composer-dock').waitFor({ state: 'visible', timeout: 20_000 });
    await expect(page.locator('.mobile-dock')).toHaveCount(0);
    await expect(page.locator('.mobile-sheet')).toHaveCount(0);
  });

  test('Android 卡片离屏跳过布局：长文靠近视口才测溢出（展开可用），菜单打开解除裁切', async ({ page }) => {
    const errors = await openAndroid(page);
    const longText = Array.from({ length: 40 }, (_, i) => `第${i + 1}句测试长文展开与离屏布局。`).join('');
    await writeNote(page, longText);
    await sheet(page).getByRole('button', { name: '完成' }).click();
    const card = page.locator('.memo-item').first();
    await expect(card).toBeVisible();
    // 共享 IntersectionObserver 靠近后实测溢出，迟一帧出现「展开」按钮
    const expand = card.getByRole('button', { name: '展开' });
    await expect(expand).toBeVisible();
    await expect(expand).toHaveAttribute('aria-expanded', 'false');
    expect(await card.evaluate((el) => getComputedStyle(el).contentVisibility)).toBe('auto');

    // 菜单向下溢出卡片边界：打开态解除 containment，菜单项可命中可点击
    await card.getByRole('button', { name: '笔记操作' }).click();
    await expect(card).toHaveClass(/is-menu-open/);
    expect(await card.evaluate((el) => getComputedStyle(el).contentVisibility)).toBe('visible');
    const menu = page.locator('.memo-menu');
    await expect(menu).toBeVisible();
    const firstItem = menu.getByRole('menuitem').first();
    await expect(firstItem).toBeVisible();
    await firstItem.click();
    await expect(menu).toHaveCount(0);
    await expect(card).not.toHaveClass(/is-menu-open/);
    expect(errors).toEqual([]);
  });
});
