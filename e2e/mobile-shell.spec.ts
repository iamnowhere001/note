import { expect, test, type Page } from '@playwright/test';
import { trackErrors } from './helpers.ts';

/**
 * Android 手机壳（M185-04）：html[data-platform='android'] 在首帧前写入模拟 Android WebView，
 * 数据层仍走浏览器 OPFS SQLite 真实存储（不 mock 笔记库），覆盖底部输入坞 / 底部输入浮层 / 返回键栈 / 抽屉 / 长按多选 / 回看 chips。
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

/** 收起输入浮层（M195-01）：点浮层上方压暗模糊的遮罩（浮层没有「完成」按钮，抓条下滑 / 遮罩 / 返回键三条路收起） */
async function closeSheet(page: Page): Promise<void> {
  await page.locator('.mobile-sheet-scrim').click({ position: { x: 12, y: 12 } });
  await expect(sheet(page)).toHaveCount(0);
}

async function back(page: Page): Promise<string> {
  return page.evaluate(() => window.__noteHandleBack?.() ?? 'exit');
}

test.describe('Android 手机壳：底部输入坞 + 底部输入浮层', () => {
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
    await closeSheet(page);
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.locator('.memo-item').first()).toContainText('安卓第二条');
    await expect(page.locator('.memo-item')).toHaveCount(2);

    // 写一半点「完成」：草稿落 note.draft.main，坞上显示「继续写：…」，再打开恢复
    await page.locator('.mobile-dock').click();
    await sheetEditor(page).fill('写到一半的草稿');
    await page.waitForTimeout(450);
    await closeSheet(page);
    await expect(page.locator('.mobile-dock')).toContainText('继续写：写到一半的草稿');
    expect(await page.evaluate(() => localStorage.getItem('note.draft.main'))).toContain('写到一半的草稿');
    await page.locator('.mobile-dock').click();
    await expect(sheetEditor(page)).toContainText('写到一半的草稿');
    await closeSheet(page);
    expect(errors).toEqual([]);
  });

  test('标签页同样用底部输入坞：默认带 #当前标签，草稿与首页隔离', async ({ page }) => {
    const errors = await openAndroid(page);
    await writeNote(page, '给标签页用的第一条 #安卓');
    await closeSheet(page);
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
    await closeSheet(page);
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
    await closeSheet(page);

    // 抽屉行高
    await page.getByRole('button', { name: '打开导航' }).click();
    const rowHeights = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.sidebar .nav-item, .sidebar .side-settings-row')].map((el) =>
        Math.round(el.getBoundingClientRect().height),
      ),
    );
    expect(rowHeights.length).toBeGreaterThan(0);
    for (const h of rowHeights) expect(h).toBeGreaterThanOrEqual(44);
    // 点遮罩右侧露出的区域关闭抽屉（遮罩中心被 320px 宽的抽屉盖住，点中心会命中抽屉）
    await page
      .locator('.scrim-in')
      .first()
      .click({ position: { x: 370, y: 400 } });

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
    await closeSheet(page);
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
    await closeSheet(page);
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
    // M192-01：chips 已有「那年今日」时，首页不再重复放第二个入口按钮
    await expect(page.getByRole('button', { name: /那年今日/ })).toHaveCount(1);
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
      await closeSheet(page);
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
    await closeSheet(page);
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

test.describe('Android 移动端体验精修（M187-01）', () => {
  // 触屏设备：pointer: coarse / hover: none，搜索关闭键显示文字「关闭」
  test.use({ hasTouch: true });

  test('搜索浮层全屏铺满：纸底无遮罩、关闭键纯文字 ≥44px、结果区贴底可滚', async ({ page }) => {
    const errors = await openAndroid(page);
    await writeNote(page, '搜索全屏化测试卡 #全屏');
    await closeSheet(page);
    await page.getByRole('button', { name: '搜索', exact: true }).click();
    const overlay = page.locator('.search-overlay');
    await expect(overlay).toBeVisible();
    const box = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>('.search-overlay');
      const panel = document.querySelector<HTMLElement>('.search-overlay .overlay-panel');
      const head = document.querySelector<HTMLElement>('.search-overlay .search-head');
      const cs = el ? getComputedStyle(el) : null;
      const r = el?.getBoundingClientRect();
      const pr = panel?.getBoundingClientRect();
      const hr = head?.getBoundingClientRect();
      return {
        vw: window.innerWidth,
        vh: window.innerHeight,
        x: r?.x ?? -1,
        y: r?.y ?? -1,
        w: r?.width ?? -1,
        h: r?.height ?? -1,
        pw: pr?.width ?? -1,
        ph: pr?.height ?? -1,
        headY: hr?.y ?? -1,
        bg: cs?.backgroundColor,
        filter: cs?.backdropFilter,
      };
    });
    expect(box.x).toBe(0);
    expect(box.y).toBe(0);
    expect(box.w).toBe(box.vw);
    expect(box.h).toBe(box.vh);
    expect(box.pw).toBe(box.vw);
    expect(box.ph).toBe(box.vh);
    expect(box.headY).toBeLessThan(40); // 头行贴顶（不再是居中弹窗的 12vh）
    expect(box.filter).toBe('none');
    expect(box.bg).not.toBe('rgba(0, 0, 0, 0)');

    const close = overlay.locator('.search-esc');
    await expect(close).toHaveText('关闭');
    const closeBox = await close.boundingBox();
    expect(closeBox?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(closeBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    const closeBg = await close.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(closeBg).toBe('rgba(0, 0, 0, 0)'); // 去掉 Esc 键帽底色
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    await close.click();
    await expect(overlay).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('输入浮层底栏（M195-01）：工具图标与圆形发送键同一行、今日一问在编辑器上方单行、浮层贴底且上方有遮罩', async ({
    page,
  }) => {
    const errors = await openAndroid(page);
    await page.locator('.mobile-dock').click();
    await expect(sheet(page)).toBeVisible();
    // 等自底滑入的 280ms 入场动画结束再量尺寸
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const rect = (sel: string) => {
        const el = document.querySelector<HTMLElement>(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height, width: r.width };
      };
      const qodText = document.querySelector<HTMLElement>('.mobile-sheet .composer-qod-text');
      const qodCs = qodText ? getComputedStyle(qodText) : null;
      const visibleTools = [
        ...document.querySelectorAll<HTMLElement>('.mobile-sheet .composer-tools .composer-tool'),
      ].filter((el) => getComputedStyle(el).display !== 'none');
      return {
        sheet: rect('.mobile-sheet'),
        sheetCs: (() => {
          const el = document.querySelector<HTMLElement>('.mobile-sheet');
          if (!el) return null;
          const cs = getComputedStyle(el);
          return {
            borderTopLeftRadius: parseFloat(cs.borderTopLeftRadius),
            borderBottomLeftRadius: parseFloat(cs.borderBottomLeftRadius),
          };
        })(),
        scrim: document.querySelector<HTMLElement>('.mobile-sheet-scrim')
          ? (() => {
              const cs = getComputedStyle(document.querySelector<HTMLElement>('.mobile-sheet-scrim')!);
              return { backdropFilter: cs.backdropFilter || cs.webkitBackdropFilter };
            })()
          : null,
        tools: rect('.mobile-sheet .composer-tools'),
        toolIcons: visibleTools.map((el) => {
          const r = el.getBoundingClientRect();
          return {
            label: el.getAttribute('aria-label') ?? '',
            width: r.width,
            height: r.height,
            top: r.top,
            right: r.right,
          };
        }),
        actions: rect('.mobile-sheet .composer-actions'),
        send: rect('.mobile-sheet .composer-actions .composer-send'),
        sendCs: (() => {
          const el = document.querySelector<HTMLElement>('.mobile-sheet .composer-actions .composer-send');
          if (!el) return null;
          const cs = getComputedStyle(el);
          return {
            borderRadius: parseFloat(cs.borderRadius),
            backgroundColor: cs.backgroundColor,
            disabled: (el as HTMLButtonElement).disabled,
          };
        })(),
        submitLabel: (() => {
          const el = document.querySelector<HTMLElement>('.mobile-sheet .composer-submit-label');
          return el ? getComputedStyle(el).display : null;
        })(),
        editor: rect('.mobile-sheet .rich-editor'),
        qod: rect('.mobile-sheet .composer-qod'),
        qodText: qodText ? { whiteSpace: qodCs?.whiteSpace, textOverflow: qodCs?.textOverflow } : null,
        titleCount: document.querySelectorAll('.mobile-sheet-title, .mobile-sheet-done').length,
        doneButton: [...document.querySelectorAll<HTMLElement>('.mobile-sheet button')].filter(
          (el) => el.textContent?.trim() === '完成',
        ).length,
      };
    });
    const vh = page.viewportSize()?.height ?? 0;
    // 底部浮层：贴底、不满屏、上圆角下直角、上方露出模糊遮罩
    expect(m.sheet).not.toBeNull();
    expect(Math.abs(m.sheet!.bottom - vh)).toBeLessThanOrEqual(1);
    expect(m.sheet!.height).toBeLessThanOrEqual(vh * 0.55);
    expect(m.sheetCs!.borderTopLeftRadius).toBeGreaterThanOrEqual(16);
    expect(m.sheetCs!.borderBottomLeftRadius).toBe(0);
    expect(m.scrim!.backdropFilter).toContain('blur');
    expect(m.titleCount).toBe(0);
    expect(m.doneButton).toBe(0);
    // 工具行：0 个顶部「完成 / 写一条」，6 个 44px 图标 + 1 个圆形发送键全部同一行（不换行、不被拉伸）
    expect(m.toolIcons.length).toBeGreaterThanOrEqual(5);
    for (const icon of m.toolIcons) {
      expect(icon.width).toBeGreaterThanOrEqual(44);
      expect(icon.height).toBeGreaterThanOrEqual(44);
      expect(Math.abs(icon.top + icon.height / 2 - (m.send!.top + m.send!.height / 2))).toBeLessThanOrEqual(4);
    }
    expect(m.tools!.height).toBeLessThanOrEqual(48);
    // 发送键：44px 圆形、只剩纸飞机图标、空态禁用
    expect(m.send!.width).toBeGreaterThanOrEqual(44);
    expect(m.send!.height).toBeGreaterThanOrEqual(44);
    expect(Math.abs(m.send!.width - m.send!.height)).toBeLessThanOrEqual(1);
    expect(m.sendCs!.borderRadius).toBeGreaterThanOrEqual(m.send!.width / 2 - 1);
    expect(m.submitLabel).toBe('none');
    expect(m.sendCs!.disabled).toBe(true);
    expect(m.actions!.right).toBeGreaterThanOrEqual(m.send!.right - 1);
    // 发送键在工具行右侧同一行，且不溢出浮层
    expect(m.send!.left).toBeGreaterThanOrEqual(m.tools!.right - 1);
    expect(m.send!.right).toBeLessThanOrEqual(m.sheet!.right + 1);
    // 今日一问在编辑器上方、单行省略
    expect(m.qod).not.toBeNull();
    expect(m.qod!.bottom).toBeLessThanOrEqual(m.editor!.top + 1);
    expect(m.qod!.height).toBeGreaterThanOrEqual(44);
    expect(m.qodText?.whiteSpace).toBe('nowrap');
    expect(m.qodText?.textOverflow).toBe('ellipsis');
    // 输入后发送键亮起主题色
    await sheetEditor(page).fill('发送键亮起');
    const enabled = await page
      .locator('.mobile-sheet .composer-actions .composer-send')
      .evaluate((el) => ({ disabled: (el as HTMLButtonElement).disabled, bg: getComputedStyle(el).backgroundColor }));
    expect(enabled.disabled).toBe(false);
    expect(enabled.bg).not.toBe(m.sendCs!.backgroundColor);
    expect(errors).toEqual([]);
  });

  test('面板抓条下滑：未达阈值回弹仍在，超过阈值收起且草稿保留在坞上', async ({ page }) => {
    const errors = await openAndroid(page);
    await page.locator('.mobile-dock').click();
    await expect(sheet(page)).toBeVisible();
    await sheetEditor(page).fill('下滑后还在的草稿');
    await page.waitForTimeout(450);
    const pointer = (type: string, y: number): Promise<void> =>
      page.evaluate(
        ({ t, cy }) => {
          const handle = document.querySelector<HTMLElement>('.mobile-sheet-handle');
          if (!handle) throw new Error('missing sheet handle');
          handle.dispatchEvent(
            new PointerEvent(t, {
              bubbles: true,
              pointerId: 3,
              pointerType: 'touch',
              clientX: 120,
              clientY: cy,
              button: 0,
            }),
          );
        },
        { t: type, cy: y },
      );
    // 慢速下滑 40px（< 96 且不快）：回弹，面板仍在，内联位移已清掉
    await pointer('pointerdown', 60);
    await pointer('pointermove', 100);
    expect(await page.locator('.mobile-sheet').evaluate((el) => (el as HTMLElement).style.transform)).toBe(
      'translateY(40px)',
    );
    await expect(page.locator('.mobile-sheet')).toHaveClass(/is-dragging/);
    await page.waitForTimeout(250);
    await pointer('pointerup', 100);
    await expect(sheet(page)).toBeVisible();
    await expect(page.locator('.mobile-sheet')).not.toHaveClass(/is-dragging/);
    expect(await page.locator('.mobile-sheet').evaluate((el) => (el as HTMLElement).style.transform)).toBe('');

    // 下滑 140px（≥ 96）：收起，草稿留在坞上，数据仍落在 note.draft.main
    await pointer('pointerdown', 60);
    await pointer('pointermove', 200);
    await pointer('pointerup', 200);
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.locator('.mobile-dock')).toContainText('继续写：下滑后还在的草稿');
    expect(errors).toEqual([]);
  });

  test('抽屉实底不透明、子页页头收掉 26px 顶部留白、Android 可点元素去双击缩放', async ({ page }) => {
    const errors = await openAndroid(page);
    await page.getByRole('button', { name: '打开导航' }).click();
    const sidebar = page.locator('.sidebar');
    await expect(sidebar).toHaveClass(/translate-x-0/);
    const bg = await sidebar.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).toMatch(/^rgb\(/); // 实底：rgb(...) 不带 alpha，不再透出时间线文字
    const touchAction = await page
      .getByRole('button', { name: '打开导航' })
      .evaluate((el) => getComputedStyle(el).touchAction);
    expect(touchAction).toBe('manipulation');
    await sidebar.getByRole('button', { name: '关闭' }).click();
    await expect(sidebar).toHaveClass(/-translate-x-full/);
    await page.evaluate(() => {
      location.hash = '#/stats';
    });
    const padTop = await page.locator('.page-head').evaluate((el) => getComputedStyle(el).paddingTop);
    expect(padTop).toBe('8px');
    expect(errors).toEqual([]);
  });

  test('Android 卡片时间精简：当天 HH:mm、同年 MM-DD HH:mm、跨年完整日期', async ({ page }) => {
    await page.clock.install({ time: new Date('2027-03-15T20:00:00') });
    const errors = await openAndroid(page);
    await page.evaluate(() => {
      const store = (window as unknown as { __noteTest?: { store: { putNote: (n: unknown) => void } } }).__noteTest
        ?.store;
      const base = {
        pinned: false,
        deletedAt: null,
        conflictOf: null,
        attachmentIds: [],
        serverRev: 0,
        dirty: false,
        localEditSeq: 1,
        neverSynced: false,
      };
      const rows = [
        { id: '70000000-0000-4000-8000-000000000001', content: '今天的卡', ts: new Date(2027, 2, 15, 9, 5).getTime() },
        {
          id: '70000000-0000-4000-8000-000000000002',
          content: '今年早些时候的卡',
          ts: new Date(2027, 0, 5, 0, 3).getTime(),
        },
        { id: '70000000-0000-4000-8000-000000000003', content: '去年的卡', ts: new Date(2026, 11, 31, 8, 0).getTime() },
      ];
      for (const r of rows) {
        store?.putNote({
          ...base,
          id: r.id,
          content: r.content,
          createdAt: r.ts,
          clientCreatedAt: r.ts,
          updatedAt: r.ts,
        });
      }
    });
    await page.reload();
    await waitShellReady(page);
    const times = await page.locator('.memo-item time').allTextContents();
    expect(times).toContain('09:05');
    expect(times).toContain('01-05 00:03');
    expect(times).toContain('2026-12-31 08:00');
    expect(errors).toEqual([]);
  });
});

test.describe('Android 横屏 / 宽屏适配与触屏细节（M188-01）', () => {
  test.use({ hasTouch: true });

  test('844×390 横屏仍是手机骨架：抽屉离屏可开、无桌面搜索框/标题、主列与输入坞同宽居中', async ({ page }) => {
    const errors = await openAndroid(page, 844, 390);
    // 侧栏离屏、固定定位（不再在宽屏变 sticky 侧栏）
    const side = await page.locator('.sidebar').boundingBox();
    expect((side?.x ?? 0) + (side?.width ?? 0)).toBeLessThanOrEqual(1);
    expect(await page.locator('.sidebar').evaluate((el) => getComputedStyle(el).position)).toBe('fixed');
    // 桌面专属控件隐藏，手机汉堡可见
    await expect(page.locator('.search-trigger')).toBeHidden();
    await expect(page.locator('.top-heading')).toBeHidden();
    const menuBtn = page.getByRole('button', { name: '打开导航' });
    await expect(menuBtn).toBeVisible();
    // 主列与输入坞限宽 640 且水平居中
    const m = await page.evaluate(() => {
      const box = (sel: string) => {
        const r = document.querySelector<HTMLElement>(sel)!.getBoundingClientRect();
        return { w: r.width, left: r.left, right: r.right };
      };
      return { main: box('.app-main'), dock: box('.mobile-dock'), vw: window.innerWidth };
    });
    expect(m.main.w).toBeLessThanOrEqual(640);
    expect(Math.abs(m.main.left - (m.vw - m.main.right))).toBeLessThanOrEqual(2);
    expect(m.dock.w).toBeLessThanOrEqual(640);
    expect(Math.abs(m.dock.left - (m.vw - m.dock.right))).toBeLessThanOrEqual(2);
    // 抽屉可开：遮罩显示、侧栏滑回屏内；返回键收起后回到离屏
    await menuBtn.click();
    await expect(page.locator('.sidebar')).toHaveClass(/translate-x-0/);
    await expect(page.locator('.scrim-in')).toBeVisible();
    await expect
      .poll(async () => Math.round((await page.locator('.sidebar').boundingBox())!.x))
      .toBeGreaterThanOrEqual(-1);
    expect(await back(page)).toBe('handled');
    await expect(page.locator('.sidebar')).toHaveClass(/-translate-x-full/);
    await expect
      .poll(async () => Math.round((await page.locator('.sidebar').boundingBox())!.x))
      .toBeLessThanOrEqual(-300);
    expect(errors).toEqual([]);
  });

  test('844×390 设置弹层用全屏移动版式：单列全屏 + 顶部横滑分类条', async ({ page }) => {
    const errors = await openAndroid(page, 844, 390);
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    await expect(page.locator('.settings-modal')).toBeVisible();
    const s = await page.evaluate(() => {
      const modal = document.querySelector<HTMLElement>('.settings-modal')!;
      const rail = document.querySelector<HTMLElement>('.settings-rail')!;
      const head = document.querySelector<HTMLElement>('.settings-rail-head')!;
      const pane = document.querySelector<HTMLElement>('.settings-pane')!;
      const r = modal.getBoundingClientRect();
      const rc = getComputedStyle(rail);
      return {
        cols: getComputedStyle(modal).gridTemplateColumns.split(' ').length,
        w: Math.round(r.width),
        h: Math.round(r.height),
        vw: window.innerWidth,
        vh: window.innerHeight,
        railDir: rc.flexDirection,
        railOverflow: rc.overflowX,
        headDisplay: getComputedStyle(head).display,
        paneW: pane.getBoundingClientRect().width,
      };
    });
    expect(s.cols).toBe(1);
    // 全屏：几乎铺满视口（经典滚动条槽 / 动态视口取整留 20px 容差）
    expect(s.w).toBeGreaterThanOrEqual(s.vw - 20);
    expect(s.h).toBeGreaterThanOrEqual(s.vh - 10);
    expect(s.railDir).toBe('row');
    expect(s.railOverflow).toBe('auto');
    expect(s.headDisplay).toBe('none');
    expect(s.paneW).toBeLessThanOrEqual(640);
    expect(errors).toEqual([]);
  });

  test('844×390 输入面板收紧为矮布局：隐藏今日一问、工具与发送同行；键盘弹起仍全部可见', async ({ page }) => {
    const errors = await openAndroid(page, 844, 390);
    await page.locator('.mobile-dock').click();
    await expect(sheet(page)).toBeVisible();
    const sheetEl = page.locator('.mobile-sheet');
    await expect(sheetEl).toHaveClass(/is-compact/);
    await expect(page.locator('.mobile-sheet .composer-qod')).toBeHidden();
    const measure = () =>
      page.evaluate(() => {
        const r = (sel: string) => {
          const el = document.querySelector<HTMLElement>(sel);
          if (!el) return null;
          const b = el.getBoundingClientRect();
          return { top: b.top, bottom: b.bottom, height: b.height };
        };
        return {
          sheet: r('.mobile-sheet'),
          send: r('.mobile-sheet .composer-actions .composer-submit'),
          tools: r('.mobile-sheet .composer-tools'),
          editor: r('.mobile-sheet .rich-editor'),
        };
      });
    const full = await measure();
    expect(full.sheet!.height).toBeLessThanOrEqual(391);
    expect(full.send!.height).toBeGreaterThanOrEqual(44);
    expect(full.send!.bottom).toBeLessThanOrEqual(full.sheet!.bottom + 1);
    // 工具条与发送同一行（横向并排），且整行在面板内
    expect(full.tools!.bottom).toBeLessThanOrEqual(full.sheet!.bottom + 1);
    expect(Math.abs(full.tools!.top - full.send!.top)).toBeLessThanOrEqual(full.send!.height);
    expect(full.tools!.top).toBeLessThanOrEqual(full.send!.top + 1);
    expect(full.editor!.height).toBeGreaterThanOrEqual(32);
    // 键盘弹起 170px：面板只剩 220px 高，发送键与工具条仍在可视区内、编辑器还有输入高度
    await page.evaluate(() => document.documentElement.style.setProperty('--kb-h', '170px'));
    await expect.poll(async () => (await measure()).sheet!.height).toBeLessThanOrEqual(221);
    const short = await measure();
    expect(short.sheet!.height).toBeLessThanOrEqual(221.5);
    expect(short.send!.bottom).toBeLessThanOrEqual(short.sheet!.bottom + 1);
    expect(short.tools!.bottom).toBeLessThanOrEqual(short.sheet!.bottom + 1);
    expect(short.editor!.height).toBeGreaterThanOrEqual(32);
    expect(errors).toEqual([]);
  });

  test('横屏安全区：顶栏 / 主列 / 输入坞 / 输入面板 / 搜索吃 --inset-top/left/right/bottom', async ({ page }) => {
    const errors = await openAndroid(page, 844, 390);
    await page.evaluate(() => {
      const s = document.documentElement.style;
      s.setProperty('--inset-top', '36px');
      s.setProperty('--inset-left', '20px');
      s.setProperty('--inset-bottom', '24px');
    });
    const m = await page.evaluate(() => {
      const pad = (sel: string) => {
        const el = document.querySelector<HTMLElement>(sel);
        if (!el) return null;
        const cs = getComputedStyle(el);
        return { top: cs.paddingTop, left: cs.paddingLeft, bottom: cs.paddingBottom };
      };
      return { header: pad('header.topbar'), main: pad('main.app-main'), dock: pad('.mobile-dock-wrap') };
    });
    expect(m.header!.top).toBe('36px');
    expect(m.main!.left).toBe('36px'); // 16px 页边 + 20px 左侧切口
    expect(m.main!.bottom).toBe('0px'); // 首页主列底部留白交给滚动区
    expect(parseFloat(m.dock!.bottom)).toBeGreaterThanOrEqual(24);
    await page.locator('.mobile-dock').click();
    await expect(sheet(page)).toBeVisible();
    await page.waitForTimeout(350);
    // 输入浮层贴底，不再吃顶部安全区；左右切口落在浮层内边距、底部手势条落在浮层正文下内边距
    const sheetPad = await page.locator('.mobile-sheet').evaluate((el) => {
      const cs = getComputedStyle(el);
      const body = el.querySelector<HTMLElement>('.mobile-sheet-body');
      return {
        top: cs.paddingTop,
        left: cs.paddingLeft,
        bodyBottom: body ? getComputedStyle(body).paddingBottom : null,
      };
    });
    expect(sheetPad.top).toBe('0px');
    expect(sheetPad.left).toBe('20px');
    expect(parseFloat(sheetPad.bodyBottom!)).toBeGreaterThanOrEqual(24);
    await closeSheet(page);
    await page.getByRole('button', { name: '搜索', exact: true }).click();
    await expect(page.locator('.search-overlay')).toBeVisible();
    const searchPad = await page.locator('.search-overlay').evaluate((el) => getComputedStyle(el).paddingLeft);
    expect(searchPad).toBe('20px');
    expect(errors).toEqual([]);
  });

  test('长按不选中界面与卡片正文、编辑态仍可选；每日回顾提示为系统通知口径', async ({ page }) => {
    const errors = await openAndroid(page);
    await writeNote(page, '长按不选中测试');
    await closeSheet(page);
    const sel = await page.evaluate(() => {
      const us = (el: Element | null) => (el ? getComputedStyle(el).userSelect : null);
      return {
        content: us(document.querySelector('.memo-content')),
        dock: us(document.querySelector('.mobile-dock')),
        topbar: us(document.querySelector('.topbar')),
      };
    });
    expect(sel.content).toBe('none');
    expect(sel.dock).toBe('none');
    expect(sel.topbar).toBe('none');
    // 进入卡片编辑：正文编辑区恢复可选
    const item = page.locator('.memo-item').first();
    await item.locator('.memo-content').dblclick();
    await expect(item.locator('[aria-label="编辑笔记"]')).toBeVisible();
    const editing = await item.evaluate((el) => {
      const editable = el.querySelector<HTMLElement>('[aria-label="编辑笔记"]');
      return editable ? getComputedStyle(editable).userSelect : null;
    });
    expect(editing).not.toBe('none');
    // 设置 › 每日回顾提示：Android 用系统通知口径，不出现桌面 / 网页说明
    await page.evaluate(() => {
      window.__noteHandleBack?.();
    });
    await page.evaluate(() => {
      location.hash = '#/settings';
    });
    await expect(page.locator('.settings-modal')).toBeVisible();
    await expect(page.getByText('到点由系统通知提醒；需允许通知权限，息屏也会提醒。')).toBeVisible();
    await expect(page.getByText('桌面端应用运行时到点提醒；网页端仅在页面打开时提醒。')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe('Android 移动端体验深度打磨（M193-01）', () => {
  test.use({ hasTouch: true });

  async function seedNotes(page: Page, count: number): Promise<void> {
    await page.evaluate((n) => {
      const store = (window as unknown as { __noteTest?: { store: { putNote: (note: unknown) => void } } }).__noteTest
        ?.store;
      const base = {
        pinned: false,
        deletedAt: null,
        conflictOf: null,
        attachmentIds: [],
        serverRev: 0,
        dirty: false,
        localEditSeq: 1,
        neverSynced: false,
      };
      const now = Date.now();
      for (let i = 1; i <= n; i += 1) {
        const ts = now - (n - i) * 60_000;
        store?.putNote({
          ...base,
          id: `71000000-0000-4000-8000-0000000000${String(i).padStart(2, '0')}`,
          content: `第${i}条卡片 #读书 #产品`,
          createdAt: ts,
          clientCreatedAt: ts,
          updatedAt: ts,
        });
      }
    }, count);
    await page.reload();
    await waitShellReady(page);
  }

  test('输入面板：抓条可见、回弹不重播入场、pointercancel 不误关、200ms 退场且焦点归还输入坞', async ({ page }) => {
    const errors = await openAndroid(page);
    const sheetEl = page.locator('.mobile-sheet');
    const pointer = (type: string, y: number): Promise<void> =>
      page.evaluate(
        ({ t, cy }) => {
          const handle = document.querySelector<HTMLElement>('.mobile-sheet-handle');
          if (!handle) throw new Error('missing sheet handle');
          handle.dispatchEvent(
            new PointerEvent(t, {
              bubbles: true,
              pointerId: 3,
              pointerType: 'touch',
              clientX: 120,
              clientY: cy,
              button: 0,
            }),
          );
        },
        { t: type, cy: y },
      );

    await page.locator('.mobile-dock').click();
    await expect(sheet(page)).toBeVisible();
    // 顶部抓条：位于头部上方留白内、不额外撑高头部
    const grab = await page.evaluate(() => {
      const g = document.querySelector<HTMLElement>('.mobile-sheet-grabber')!;
      const h = document.querySelector<HTMLElement>('.mobile-sheet-handle')!;
      const s = document.querySelector<HTMLElement>('.mobile-sheet')!;
      const gr = g.getBoundingClientRect();
      const hr = h.getBoundingClientRect();
      const sr = s.getBoundingClientRect();
      return {
        w: gr.width,
        h: gr.height,
        top: gr.top,
        handleBottom: hr.bottom,
        handleTop: hr.top,
        centerGap: Math.abs(gr.left + gr.width / 2 - (sr.left + sr.width / 2)),
        sheetTop: sr.top,
      };
    });
    expect(grab.w).toBeGreaterThanOrEqual(30);
    expect(grab.w).toBeLessThanOrEqual(48);
    expect(grab.h).toBeGreaterThanOrEqual(3);
    expect(grab.h).toBeLessThanOrEqual(5);
    expect(grab.top).toBeGreaterThanOrEqual(grab.handleTop);
    expect(grab.top).toBeLessThan(grab.handleBottom);
    // 抓条是浮层最顶上的唯一把手：水平居中、抓条压在浮层上缘
    expect(grab.centerGap).toBeLessThanOrEqual(1);
    expect(grab.handleTop - grab.sheetTop).toBeLessThanOrEqual(2);
    // 面板打开时背景 #root inert，焦点在编辑器
    await expect(page.locator('#root')).toHaveAttribute('inert', '');
    await expect(sheetEditor(page)).toBeFocused();
    await page.waitForTimeout(400);

    // 慢速下滑 40px 回弹：不重播入场动画，内联位移清空
    await pointer('pointerdown', 60);
    await pointer('pointermove', 100);
    await expect(sheetEl).toHaveClass(/is-dragging/);
    await page.waitForTimeout(250);
    await pointer('pointerup', 100);
    await expect(sheet(page)).toBeVisible();
    await expect(sheetEl).not.toHaveClass(/is-dragging/);
    expect(await sheetEl.evaluate((el) => (el as HTMLElement).style.transform)).toBe('');
    await expect
      .poll(() =>
        sheetEl.evaluate((el) =>
          el
            .getAnimations()
            .some((a) => (a as Animation & { animationName?: string }).animationName === 'mobile-sheet-in'),
        ),
      )
      .toBe(false);

    // pointercancel（即使已下滑 140px）不关闭面板
    await pointer('pointerdown', 60);
    await pointer('pointermove', 200);
    await pointer('pointercancel', 200);
    await page.waitForTimeout(250);
    await expect(sheet(page)).toBeVisible();
    await expect(sheetEl).not.toHaveClass(/is-dragging/);
    expect(await sheetEl.evaluate((el) => (el as HTMLElement).style.transform)).toBe('');

    // 点遮罩收起：先进 is-closing 退场，约 200ms 后卸载，焦点回到底部输入坞
    await page.locator('.mobile-sheet-scrim').click({ position: { x: 12, y: 12 } });
    await expect(sheetEl).toHaveClass(/is-closing/);
    await expect(sheet(page)).toHaveCount(0, { timeout: 2000 });
    expect(await page.locator('#root').getAttribute('inert')).toBeNull();
    await expect(page.locator('.mobile-dock')).toBeFocused();

    // 拖拽 140px 收起：同样走 is-closing 退场，草稿摘要留在坞上
    await page.locator('.mobile-dock').click();
    await expect(sheet(page)).toBeVisible();
    await sheetEditor(page).fill('拖拽收起的草稿');
    await page.waitForTimeout(400);
    await pointer('pointerdown', 60);
    await pointer('pointermove', 200);
    await pointer('pointerup', 200);
    await expect(sheetEl).toHaveClass(/is-closing/);
    await expect(sheet(page)).toHaveCount(0, { timeout: 2000 });
    await expect(page.locator('.mobile-dock')).toContainText('继续写：拖拽收起的草稿');
    await expect(page.locator('.mobile-dock')).toBeFocused();

    // 减少动态偏好：无入场/退场动画，关闭即时卸载
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('.mobile-dock').click();
    await expect(sheet(page)).toBeVisible();
    expect(await sheetEl.evaluate((el) => el.getAnimations().length)).toBe(0);
    await closeSheet(page);
    await expect(sheet(page)).toHaveCount(0);
    expect(await page.locator('#root').getAttribute('inert')).toBeNull();
    await expect(page.locator('.mobile-dock')).toBeFocused();
    expect(errors).toEqual([]);
  });

  test('卡片菜单避让视口：顶部向下、底部自动向上翻转并完整落在滚动区可视范围内', async ({ page }) => {
    const errors = await openAndroid(page);
    await seedNotes(page, 10);
    const menu = page.locator('.memo-menu');

    // 第一张卡靠近顶部：保持默认向下
    const first = page.locator('.memo-item').first();
    await first.scrollIntoViewIfNeeded();
    await first.getByRole('button', { name: '笔记操作' }).click();
    await expect(menu).toBeVisible();
    await expect(menu).not.toHaveClass(/is-up/);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);

    // 最后一张卡贴底：菜单向上翻转，整体落在 .feed-scroll 可视区内
    const last = page.locator('.memo-item').last();
    await last.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await last.getByRole('button', { name: '笔记操作' }).click();
    await expect(menu).toBeVisible();
    await expect(menu).toHaveClass(/is-up/);
    const m = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>('.memo-menu')!;
      const feed = document.querySelector<HTMLElement>('.feed-scroll')!;
      const mr = el.getBoundingClientRect();
      const fr = feed.getBoundingClientRect();
      return {
        top: mr.top,
        bottom: mr.bottom,
        left: mr.left,
        right: mr.right,
        feedTop: fr.top,
        feedBottom: fr.bottom,
        vw: window.innerWidth,
      };
    });
    expect(m.top).toBeGreaterThanOrEqual(m.feedTop - 1);
    expect(m.bottom).toBeLessThanOrEqual(m.feedBottom + 1);
    expect(m.left).toBeGreaterThanOrEqual(0);
    expect(m.right).toBeLessThanOrEqual(m.vw + 1);
    // 菜单项仍可点：进入编辑态
    await menu.getByRole('menuitem', { name: '编辑' }).click();
    await expect(last.locator('[aria-label="编辑笔记"]')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('触控命中补齐：卡片标签伪元素 44px 命中、抽屉搜索 44px、周报七日柱与翻周 ≥44px；抽屉开合联动 inert', async ({
    page,
  }) => {
    const errors = await openAndroid(page);
    await seedNotes(page, 3);

    // 卡片内 #标签：视觉仍 22px 高，伪元素上下外扩后点按命中
    const tag = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>('.memo-item .tag-inline')!;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const hit = (y: number): boolean => document.elementFromPoint(cx, y)?.closest('.tag-inline') === el;
      return { height: r.height, above: hit(r.top - 8), below: hit(r.bottom + 8) };
    });
    expect(tag.height).toBeLessThanOrEqual(24);
    expect(tag.above).toBe(true);
    expect(tag.below).toBe(true);

    // 抽屉：打开后主列 inert、侧栏可用；标签搜索输入与清空键 44px
    await page.getByRole('button', { name: '打开导航' }).click();
    const sidebar = page.locator('.sidebar');
    await expect(sidebar).toHaveClass(/translate-x-0/);
    await expect(page.locator('.feed-column')).toHaveAttribute('inert', '');
    expect(await sidebar.getAttribute('inert')).toBeNull();
    await sidebar.getByRole('button', { name: '搜索标签' }).click();
    const input = sidebar.locator('.tag-search-input');
    await expect(input).toBeVisible();
    const inputBox = await input.boundingBox();
    expect(inputBox!.height).toBeGreaterThanOrEqual(44);
    await input.fill('读');
    const clear = sidebar.locator('.tag-search-clear');
    const clearBox = await clear.boundingBox();
    expect(clearBox!.width).toBeGreaterThanOrEqual(44);
    expect(clearBox!.height).toBeGreaterThanOrEqual(44);
    await sidebar.getByRole('button', { name: '关闭' }).click();
    await expect(sidebar).toHaveClass(/-translate-x-full/);
    expect(await page.locator('.feed-column').getAttribute('inert')).toBeNull();
    await expect(sidebar).toHaveAttribute('inert', '');

    // 周报：七日柱每列 ≥44px、翻周/选周 ≥44px、无横向溢出
    await page.evaluate(() => {
      location.hash = '#/weekly';
    });
    await page.locator('.weekly-heat').waitFor({ state: 'visible', timeout: 20_000 });
    const weekly = await page.evaluate(() => {
      const days = [...document.querySelectorAll<HTMLElement>('.weekly-day')].map(
        (el) => el.getBoundingClientRect().width,
      );
      const navs = [...document.querySelectorAll<HTMLElement>('.weekly-nav-btn, .weekly-week-btn')].map((el) => {
        const r = el.getBoundingClientRect();
        return { w: r.width, h: r.height };
      });
      return { days, navs, overflow: document.documentElement.scrollWidth - window.innerWidth };
    });
    expect(weekly.days.length).toBe(7);
    for (const w of weekly.days) expect(w).toBeGreaterThanOrEqual(44);
    expect(weekly.navs.length).toBeGreaterThanOrEqual(3);
    for (const n of weekly.navs) {
      expect(n.w).toBeGreaterThanOrEqual(44);
      expect(n.h).toBeGreaterThanOrEqual(44);
    }
    expect(weekly.overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });

  test('844×390 横屏：抽屉关闭时侧栏 inert，打开后主列 inert，返回键收起后恢复', async ({ page }) => {
    const errors = await openAndroid(page, 844, 390);
    const sidebar = page.locator('.sidebar');
    await expect(sidebar).toHaveAttribute('inert', '');
    expect(await page.locator('.feed-column').getAttribute('inert')).toBeNull();
    await page.getByRole('button', { name: '打开导航' }).click();
    await expect(sidebar).toHaveClass(/translate-x-0/);
    expect(await sidebar.getAttribute('inert')).toBeNull();
    await expect(page.locator('.feed-column')).toHaveAttribute('inert', '');
    expect(await back(page)).toBe('handled');
    await expect(sidebar).toHaveClass(/-translate-x-full/);
    await expect(sidebar).toHaveAttribute('inert', '');
    expect(await page.locator('.feed-column').getAttribute('inert')).toBeNull();
    expect(errors).toEqual([]);
  });

  test('PWA 390（非 Android 壳）保持默认向下菜单与标签视觉尺寸，不被 Android 规则影响', async ({ page }) => {
    const errors = trackErrors(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.locator('.composer-dock').waitFor({ state: 'visible', timeout: 20_000 });
    await page.waitForFunction(() => document.documentElement.dataset.noteStore === 'sqlite', undefined, {
      timeout: 20_000,
    });
    await page.evaluate(() => {
      const store = (window as unknown as { __noteTest?: { store: { putNote: (note: unknown) => void } } }).__noteTest
        ?.store;
      const base = {
        pinned: false,
        deletedAt: null,
        conflictOf: null,
        attachmentIds: [],
        serverRev: 0,
        dirty: false,
        localEditSeq: 1,
        neverSynced: false,
      };
      const now = Date.now();
      for (let i = 1; i <= 8; i += 1) {
        const ts = now - (8 - i) * 60_000;
        store?.putNote({
          ...base,
          id: `73000000-0000-4000-8000-00000000000${i}`,
          content: `PWA 第${i}条 #读书`,
          createdAt: ts,
          clientCreatedAt: ts,
          updatedAt: ts,
        });
      }
    });
    await page.reload();
    await page.locator('.composer-dock').waitFor({ state: 'visible', timeout: 20_000 });
    await page.waitForFunction(() => document.documentElement.dataset.noteStore === 'sqlite', undefined, {
      timeout: 20_000,
    });
    const last = page.locator('.memo-item').last();
    await last.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await last.getByRole('button', { name: '笔记操作' }).click();
    const menu = page.locator('.memo-menu');
    await expect(menu).toBeVisible();
    await expect(menu).not.toHaveClass(/is-up/);
    const tag = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>('.memo-item .tag-inline')!;
      const r = el.getBoundingClientRect();
      const above = document.elementFromPoint(r.left + r.width / 2, r.top - 8);
      return { height: r.height, aboveSame: above?.closest('.tag-inline') === el };
    });
    expect(tag.height).toBeLessThanOrEqual(24);
    expect(tag.aboveSame).toBe(false);
    expect(errors).toEqual([]);
  });
});

test.describe('Android 底部输入浮层（M195-01 · 参考 flomo 移动端）', () => {
  test.use({ hasTouch: true });

  test('浮层随内容长高、键盘弹起贴键盘上沿、上方始终露出遮罩', async ({ page }) => {
    const errors = await openAndroid(page);
    await page.locator('.mobile-dock').click();
    await expect(sheet(page)).toBeVisible();
    await page.waitForTimeout(400);
    const measure = () =>
      page.evaluate(() => {
        const r = (sel: string) => {
          const el = document.querySelector<HTMLElement>(sel)!;
          const b = el.getBoundingClientRect();
          return { top: b.top, bottom: b.bottom, height: b.height };
        };
        return {
          sheet: r('.mobile-sheet'),
          editor: r('.mobile-sheet .rich-editor'),
          tools: r('.mobile-sheet .composer-tools'),
          scrim: r('.mobile-sheet-scrim'),
        };
      });
    const vh = page.viewportSize()?.height ?? 0;
    const empty = await measure();
    // 空态浮层只占底部一小块：上方大段露出模糊时间线
    expect(empty.sheet!.height).toBeLessThanOrEqual(vh * 0.55);
    expect(empty.sheet!.top).toBeGreaterThanOrEqual(vh * 0.45);
    expect(empty.scrim!.top).toBe(0);

    // 内容变长：浮层跟着长高，工具行被往下推而不是压住正文
    await sheetEditor(page).fill('第一行\n第二行\n第三行\n第四行\n第五行\n第六行');
    await page.waitForTimeout(250);
    const grown = await measure();
    expect(grown.sheet!.height).toBeGreaterThan(empty.sheet!.height + 16);
    expect(grown.editor!.bottom).toBeLessThanOrEqual(grown.tools!.top + 1);
    expect(grown.sheet!.top).toBeGreaterThan(0);

    // 键盘弹起 320px：浮层整块上移贴住键盘上沿，上方仍露出遮罩
    await page.evaluate(() => document.documentElement.style.setProperty('--kb-h', '320px'));
    await expect.poll(async () => (await measure()).sheet!.bottom).toBeLessThanOrEqual(vh - 320 + 1);
    const kb = await measure();
    expect(Math.abs(kb.sheet!.bottom - (vh - 320))).toBeLessThanOrEqual(1);
    expect(kb.scrim!.bottom).toBeLessThanOrEqual(vh - 320 + 1);
    expect(kb.sheet!.top).toBeGreaterThan(0);
    expect(kb.tools!.bottom).toBeLessThanOrEqual(kb.sheet!.bottom + 1);
    // 遮罩只剩浮层上方一段，点它仍可收起
    await page.locator('.mobile-sheet-scrim').click({ position: { x: 12, y: 12 } });
    await expect(sheet(page)).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('补全列表贴底停靠：不盖住工具行与发送键，选中后标签落进正文', async ({ page }) => {
    const errors = await openAndroid(page);
    await writeNote(page, '给补全用的标签 #读书');
    await closeSheet(page);
    await page.locator('.mobile-dock').click();
    await expect(sheet(page)).toBeVisible();
    await page.waitForTimeout(400);
    const editor = sheetEditor(page);
    await editor.pressSequentially('#读');
    const list = page.getByRole('listbox', { name: '标签补全' });
    await expect(list).toBeVisible();
    const geo = await page.evaluate(() => {
      const rect = (sel: string) => {
        const el = document.querySelector<HTMLElement>(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height };
      };
      return {
        list: rect('.mobile-sheet .rich-popover-docked'),
        inline: document.querySelector<HTMLElement>('.mobile-sheet .rich-popover-docked')?.style.top ?? '',
        tools: rect('.mobile-sheet .composer-tools'),
        send: rect('.mobile-sheet .composer-actions .composer-send'),
        sheet: rect('.mobile-sheet'),
      };
    });
    expect(geo.list).not.toBeNull();
    // 贴底停靠：不跟随光标走内联 top / left，整块压在工具行上方，发送键仍可点
    expect(geo.inline).toBe('');
    expect(geo.list!.bottom).toBeLessThanOrEqual(geo.tools!.top + 1);
    expect(geo.list!.top).toBeGreaterThanOrEqual(geo.sheet!.top);
    expect(geo.list!.left).toBeGreaterThan(geo.sheet!.left);
    await expect(page.locator('.mobile-sheet .composer-actions .composer-send')).toBeEnabled();
    await list.getByRole('option', { name: /#读书/ }).click();
    await expect(editor).toContainText('#读书');
    await expect(list).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('时间胶囊展开：日期框单独一行不与工具图标挤在一起，发送键仍可点', async ({ page }) => {
    const errors = await openAndroid(page);
    await page.locator('.mobile-dock').click();
    await expect(sheet(page)).toBeVisible();
    await page.waitForTimeout(400);
    await sheet(page).getByRole('button', { name: '时间胶囊' }).click();
    const date = page.locator('.mobile-sheet .capsule-date');
    await expect(date).toBeVisible();
    const geo = await page.evaluate(() => {
      const r = (sel: string) => {
        const el = document.querySelector<HTMLElement>(sel)!;
        const b = el.getBoundingClientRect();
        return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, height: b.height };
      };
      return {
        date: r('.mobile-sheet .capsule-date'),
        tools: r('.mobile-sheet .composer-tools'),
        send: r('.mobile-sheet .composer-actions .composer-send'),
        sheet: r('.mobile-sheet'),
      };
    });
    expect(geo.date.height).toBeGreaterThanOrEqual(44);
    expect(geo.date.top).toBeGreaterThanOrEqual(geo.tools.top + 43);
    expect(geo.date.right).toBeLessThanOrEqual(geo.sheet.right + 1);
    expect(geo.send.height).toBeGreaterThanOrEqual(44);
    expect(geo.send.right).toBeLessThanOrEqual(geo.sheet.right + 1);
    expect(errors).toEqual([]);
  });
});
