import { expect, test } from '@playwright/test';
import { feedScrollTop, scrollFeedTo, sendNote, waitReady } from './helpers.ts';

/**
 * 页面切换手感（M184-01）：
 *  - 同页筛选（日期 / 分类）与标签↔标签只换数据不重挂：输入台 / 列表实例保留、笔记流回顶、视图不闪透明；
 *  - 顶层视图切换不再有「空白 2 帧」；
 *  - 冷分块导航（未悬停预取）时侧栏入口立即高亮，路由提交等分块就绪后跟上。
 */
test.describe('页面切换手感（M184-01）', () => {
  test('分类筛选不重挂输入台与列表，笔记流回顶且视图不闪透明', async ({ page }) => {
    await waitReady(page);
    for (let i = 0; i < 10; i += 1) {
      await sendNote(page, `第 ${i + 1} 条筛选测试笔记 https://example.com/${i}：${'内容'.repeat(20)}`);
    }
    await scrollFeedTo(page, 500);
    await expect.poll(() => feedScrollTop(page)).toBeGreaterThan(300);

    const result = await page.evaluate(async () => {
      const main = document.querySelector('main');
      const viewBefore = main?.querySelector('.view-in');
      const composerBefore = document.querySelector('[aria-label="笔记内容"]');
      const cardBefore = document.querySelector('.memo-item');
      const btn = [...document.querySelectorAll('button')].find((b) =>
        (b.textContent?.trim() ?? '').startsWith('有链接'),
      );
      btn?.click();
      const opacity: string[] = [];
      await new Promise<void>((resolve) => {
        const t0 = performance.now();
        const tick = () => {
          const vi = main?.querySelector('.view-in');
          opacity.push(vi ? getComputedStyle(vi).opacity : 'missing');
          if (performance.now() - t0 > 220) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      return {
        found: Boolean(btn),
        hash: location.hash,
        sameView: main?.querySelector('.view-in') === viewBefore,
        sameComposer: document.querySelector('[aria-label="笔记内容"]') === composerBefore,
        sameCard: document.querySelector('.memo-item') === cardBefore,
        scrollTop: document.querySelector<HTMLElement>('.feed-scroll')?.scrollTop ?? -1,
        opacity,
      };
    });
    expect(result.found).toBe(true);
    expect(result.hash).toBe('#/category/has-link');
    expect(result.sameView).toBe(true);
    expect(result.sameComposer).toBe(true);
    expect(result.sameCard).toBe(true);
    expect(result.scrollTop).toBe(0);
    expect(result.opacity.every((op) => op === '1')).toBe(true);
  });

  test('标签↔标签只换列表数据不重挂列表，输入台按标签重建', async ({ page }) => {
    await waitReady(page);
    await sendNote(page, '#读书 第一张读书笔记');
    await sendNote(page, '#工作 第一张工作笔记');
    await page.locator('aside button', { hasText: '#读书' }).first().click();
    await expect(page).toHaveURL(/#\/tags\//);
    const listBefore = page.locator('.feed-scroll');
    await expect(listBefore.locator('.memo-item')).toHaveCount(1);
    await page.evaluate(() => {
      const el = document.querySelector('.feed-scroll');
      if (el) (el as HTMLElement & { __marker?: string }).__marker = 'same-list';
      const composer = document.querySelector('[aria-label="笔记内容"]');
      if (composer) (composer as HTMLElement & { __marker?: string }).__marker = 'old-composer';
    });
    await page.locator('aside button', { hasText: '#工作' }).first().click();
    await expect.poll(() => page.evaluate(() => location.hash)).toContain(encodeURIComponent('工作'));
    // 路由提交是异步的：等输入台按新 tagKey 重建完成再断言列表实例未重挂
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (document.querySelector('[aria-label="笔记内容"]') as (HTMLElement & { __marker?: string }) | null)
              ?.__marker !== 'old-composer',
        ),
      )
      .toBe(true);
    const after = await page.evaluate(() => ({
      sameList:
        (document.querySelector('.feed-scroll') as (HTMLElement & { __marker?: string }) | null)?.__marker ===
        'same-list',
      sameComposer:
        (document.querySelector('[aria-label="笔记内容"]') as (HTMLElement & { __marker?: string }) | null)
          ?.__marker === 'old-composer',
    }));
    expect(after.sameList).toBe(true);
    expect(after.sameComposer).toBe(false);
  });

  test('顶层切换不闪空白帧；冷分块导航先高亮侧栏入口再提交视图', async ({ page }) => {
    await page.route('**/chunks/StatsView-*.js', async (route) => {
      await new Promise((r) => setTimeout(r, 450));
      await route.continue();
    });
    await waitReady(page);
    await sendNote(page, '第一条笔记');
    const res = await page.evaluate(async () => {
      const main = document.querySelector('main');
      const viewBefore = main?.querySelector('.view-in');
      const btn = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === '记录统计');
      const beforeCurrent = btn?.getAttribute('aria-current');
      btn?.click();
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
      const pendingCurrent = btn?.getAttribute('aria-current');
      const pendingTitle = main?.querySelector('.page-title')?.textContent ?? null;
      const t0 = performance.now();
      await new Promise<void>((resolve) => {
        const check = () => {
          if (main?.querySelector('.view-in') !== viewBefore && main.querySelector('.page-title')) resolve();
          else if (performance.now() - t0 > 5000) resolve();
          else requestAnimationFrame(check);
        };
        requestAnimationFrame(check);
      });
      const opacity: string[] = [];
      await new Promise<void>((resolve) => {
        const start = performance.now();
        const tick = () => {
          const vi = main?.querySelector('.view-in');
          opacity.push(vi ? getComputedStyle(vi).opacity : 'missing');
          if (performance.now() - start > 120) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      return {
        found: Boolean(btn),
        beforeCurrent,
        pendingCurrent,
        pendingTitle,
        switched: main?.querySelector('.view-in') !== viewBefore,
        title: main?.querySelector('.page-title')?.textContent ?? null,
        opacity,
      };
    });
    expect(res.found).toBe(true);
    expect(res.beforeCurrent).toBeNull();
    // 分块还没到时入口已经亮起，但页面仍是旧视图
    expect(res.pendingCurrent).toBe('page');
    expect(res.pendingTitle).not.toBe('记录统计');
    expect(res.switched).toBe(true);
    expect(res.title).toBe('记录统计');
    expect(res.opacity.every((op) => op === '1')).toBe(true);
  });
});
