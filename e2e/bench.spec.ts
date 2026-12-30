import { expect, test } from '@playwright/test';
import { emptySnapshot, makeNote, waitReady } from './helpers.ts';

/**
 * 性能基准（需要 NOTE_BENCH=1 才运行；pnpm test:bench）：
 *  - 2 万条笔记、2 字中文搜索耗时（目标 P95 < 100ms）；
 *  - 1 万条笔记时间线渲染与滚动帧率（目标 60fps）。
 */
test.describe('性能基准 @bench', () => {
  test.skip(!process.env.NOTE_BENCH, '需要 NOTE_BENCH=1（pnpm test:bench）');

  test('2 万条笔记：搜索 2 字中文 P50/P95', async ({ page }) => {
    test.setTimeout(240_000);
    await waitReady(page);
    const importMs = await page.evaluate(async (snapshot) => {
      const store = window.__noteTest!.store as unknown as {
        importSnapshot: (s: unknown) => { notes: number };
      };
      const started = performance.now();
      const res = store.importSnapshot(snapshot);
      if (res.notes !== 20000) throw new Error(`导入数量不对：${res.notes}`);
      return performance.now() - started;
    }, await buildSnapshot(20_000));
    console.log(`BENCH import 20000 notes: ${importMs.toFixed(0)} ms`);

    const timings = await page.evaluate(async () => {
      const store = window.__noteTest!.store as { searchNotes: (q: string) => Promise<unknown[]> };
      const queries = ['睡眠', '读书', '产品', '工作', '计划'];
      const samples: number[] = [];
      for (const q of queries) {
        for (let i = 0; i < 10; i += 1) {
          const t0 = performance.now();
          const hits = await store.searchNotes(q);
          samples.push(performance.now() - t0);
          if (!Array.isArray(hits)) throw new Error('searchNotes 返回值异常');
        }
      }
      samples.sort((a, b) => a - b);
      const at = (p: number) => samples[Math.min(samples.length - 1, Math.floor(samples.length * p))]!;
      return { count: samples.length, p50: at(0.5), p95: at(0.95), max: samples[samples.length - 1]! };
    });
    console.log(`BENCH search(2 CJK chars, 20000 notes): P50=${timings.p50.toFixed(1)} ms P95=${timings.p95.toFixed(1)} ms max=${timings.max.toFixed(1)} ms (n=${timings.count})`);
    expect(timings.p95).toBeLessThan(100);
  });

  test('1 万条笔记：时间线渲染与滚动帧率', async ({ page }) => {
    test.setTimeout(240_000);
    await waitReady(page);
    await page.evaluate(async (snapshot) => {
      const store = window.__noteTest!.store as unknown as { importSnapshot: (s: unknown) => { notes: number } };
      const res = store.importSnapshot(snapshot);
      if (res.notes !== 10000) throw new Error(`导入数量不对：${res.notes}`);
      // 写入是写后队列（fire-and-forget）：用一次按序的 search 请求确认之前的 op 已被 worker 处理并落盘
      await (store as unknown as { searchNotes: (q: string) => Promise<unknown[]> }).searchNotes('睡眠');
    }, await buildSnapshot(10_000));
    const reloadStart = Date.now();
    await page.reload();
    await page.locator('[aria-label="笔记内容"][contenteditable]').waitFor({ state: 'visible', timeout: 60_000 });
    await page.waitForFunction(() => document.documentElement.dataset.noteStore !== undefined);
    await page.locator('.memo-item').first().waitFor({ state: 'visible', timeout: 60_000 });
    await page.waitForTimeout(500);
    const renderMs = Date.now() - reloadStart;
    const domCount = await page.locator('.memo-item').count();
    console.log(`BENCH timeline 10000 notes: reload→ready ${renderMs} ms, .memo-item count=${domCount}`);

    const scroll = await page.evaluate(async () => {
      const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
      const frames: number[] = [];
      let last = performance.now();
      let running = true;
      const tick = (t: number) => {
        frames.push(t - last);
        last = t;
        if (running) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      const scroller = document.querySelector<HTMLElement>('.feed-scroll');
      const maxScroll = scroller
        ? Math.max(0, scroller.scrollHeight - scroller.clientHeight)
        : Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const steps = 90;
      for (let i = 1; i <= steps; i += 1) {
        const y = Math.round((maxScroll * i) / steps);
        if (scroller) scroller.scrollTop = y;
        else window.scrollTo(0, y);
        await sleep(16);
      }
      running = false;
      await sleep(50);
      const sorted = [...frames].sort((a, b) => a - b);
      const avg = frames.reduce((a, b) => a + b, 0) / Math.max(1, frames.length);
      const long = frames.filter((f) => f > 50).length;
      return {
        frames: frames.length,
        avgFrameMs: avg,
        fps: 1000 / avg,
        p95: sorted[Math.floor(sorted.length * 0.95)] ?? 0,
        longFrames: long,
        scrollHeight: maxScroll,
      };
    });
    console.log(
      `BENCH timeline scroll(10000 notes): avgFrame=${scroll.avgFrameMs.toFixed(1)} ms (~${scroll.fps.toFixed(1)} fps) P95=${scroll.p95.toFixed(1)} ms longFrames(>50ms)=${scroll.longFrames}/${scroll.frames} scrollHeight=${scroll.scrollHeight}`,
    );
    // 记录结果供报告；是否上虚拟列表由报告结论决定（这里先不硬失败，用 data 附件保存数字）
    test.info().annotations.push({
      type: 'bench',
      description: JSON.stringify({ renderMs, domCount, ...scroll }),
    });
  });
});

/**
 * 启动与设置性能（M100-02）：3000 条笔记热启动 LCP 不再被逐张卡片入场动画推迟（基线 460ms）；
 * 设置弹窗首次冷开（不经悬停预取）不再等新挂载 Suspense 边界的约 300ms 重试。
 */
test.describe('启动与设置性能 @bench', () => {
  test.skip(!process.env.NOTE_BENCH, '需要 NOTE_BENCH=1（pnpm test:bench）');

  test('3000 条笔记：热启动 LCP 与设置首次冷开', async ({ page }) => {
    test.setTimeout(180_000);
    await waitReady(page);
    await page.addInitScript(() => {
      const paints: { fcp?: number; lcp?: number } = {};
      (window as unknown as { __benchPaints?: typeof paints }).__benchPaints = paints;
      try {
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            if (e.name === 'first-contentful-paint') paints.fcp = Math.round(e.startTime);
          }
        }).observe({ entryTypes: ['paint'] });
        new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const last = entries[entries.length - 1];
          if (last) paints.lcp = Math.round(last.startTime);
        }).observe({ entryTypes: ['largest-contentful-paint'] });
      } catch {
        // 不支持 paint 观察时保持空对象，断言会暴露缺失
      }
    });
    const snapshot = await buildSnapshot(3000);
    await page.evaluate(async (snap) => {
      const store = window.__noteTest!.store as unknown as {
        putNote: (n: unknown) => void;
        searchNotes: (q: string) => Promise<unknown>;
      };
      for (const note of Object.values(snap.notes)) store.putNote(note);
      await store.searchNotes('睡眠');
    }, snapshot);
    await page.reload();
    await page.locator('.memo-item').first().waitFor({ state: 'visible', timeout: 60_000 });
    await page.waitForTimeout(400);
    const paints = await page.evaluate(
      () => (window as unknown as { __benchPaints?: { fcp?: number; lcp?: number } }).__benchPaints ?? {},
    );
    const settingsMs = await page.evaluate(async () => {
      const t0 = performance.now();
      location.hash = '#/settings';
      return await new Promise<number>((resolve) => {
        const check = () => {
          if (document.querySelector('.settings-modal')) {
            resolve(Math.round(performance.now() - t0));
            return;
          }
          if (performance.now() - t0 > 2000) {
            resolve(9999);
            return;
          }
          requestAnimationFrame(check);
        };
        requestAnimationFrame(check);
      });
    });
    // 首屏静态卡片不应再带动画：逐张错峰动画会把 LCP 推到动画结束（并行跑基准时计时会抖动，这里做确定性断言）
    const firstCardAnimation = await page.evaluate(() => {
      const card = document.querySelector('.memo-item');
      return card ? getComputedStyle(card).animationName : 'missing';
    });
    console.log(`BENCH startup: FCP=${paints.fcp}ms LCP=${paints.lcp}ms settingsCold=${settingsMs}ms firstCardAnimation=${firstCardAnimation}`);
    test.info().annotations.push({ type: 'bench', description: JSON.stringify({ paints, settingsMs, firstCardAnimation }) });
    expect(firstCardAnimation).toBe('none');
    // 并行（4 worker）下 LCP 会受 CPU 竞争影响（实测 304–416ms，基线约 460ms+），给宽上限防抖
    expect(paints.lcp ?? 9999).toBeLessThan(600);
    expect(settingsMs).toBeLessThan(120);
  });
});

async function buildSnapshot(count: number) {
  const words = ['睡眠', '读书', '产品', '工作', '计划', '东湖', '咖啡', '散步', '笔记', '复盘'];
  const now = Date.now();
  const notes = [];
  for (let i = 0; i < count; i += 1) {
    const createdAt = now - (count - i) * 60_000;
    const w = words[i % words.length]!;
    const text = `#记录 第 ${i + 1} 条关于${w}的笔记，用来验证本地搜索与时间线性能。` + (i % 50 === 0 ? `重点${w}复盘` : '');
    notes.push(makeNote(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, text, createdAt));
  }
  return emptySnapshot(notes);
}
/**
 * 页面切换性能（M95-01）：3000 条笔记下从首页点侧栏进入各视图。
 * 记录首开（冷分块）与复开耗时，并断言切换过程中不再闪现「正在载入…」占位（Suspense 揭示节流曾带来约 300ms 延迟）。
 */
test.describe('页面切换性能 @bench', () => {
  test.skip(!process.env.NOTE_BENCH, '需要 NOTE_BENCH=1（pnpm test:bench）');

  test('3000 条笔记：侧栏切换首开 / 复开，无载入占位闪屏', async ({ page }) => {
    test.setTimeout(240_000);
    await waitReady(page);
    const snapshot = await buildSnapshot(3000);
    await page.evaluate(async (snap) => {
      const store = window.__noteTest!.store as unknown as {
        putNote: (n: unknown) => void;
        searchNotes: (q: string) => Promise<unknown>;
      };
      for (const note of Object.values(snap.notes)) store.putNote(note);
      await store.searchNotes('睡眠');
    }, snapshot);
    await page.reload();
    await page.locator('.memo-item').first().waitFor({ state: 'visible', timeout: 60_000 });
    await page.waitForTimeout(1200); // 等空闲预取跑完

    // 回看台（ADR-0065）：侧栏「回看台」进今日，其余四个时间尺度由页顶镜头条切换
    const steps = [
      { label: '回看台', from: 'home' },
      { label: '思维工具', from: 'home' },
      { label: '知识库', from: 'home' },
      { label: '回收站', from: 'home' },
      { label: '本周', from: 'recall' },
      { label: '漫步', from: 'recall' },
      { label: '地图', from: 'recall' },
      { label: '统计', from: 'recall' },
    ] as const;
    const goHome = async (from: 'home' | 'recall') => {
      await page.evaluate((target) => {
        location.hash = target;
      }, from === 'home' ? '#/' : '#/review');
      if (from === 'home') {
        await page.locator('[aria-label="笔记内容"][contenteditable]').waitFor({ state: 'visible', timeout: 20_000 });
      } else {
        await page.locator('.recall-lens').waitFor({ state: 'visible', timeout: 20_000 });
      }
      await page.waitForTimeout(120);
    };
    const switchTo = async (label: string) => {
      const res = await page.evaluate(async (text) => {
        const main = document.querySelector('main');
        const old = main?.querySelector('.view-in > *');
        old?.setAttribute('data-bench-old', '1');
        let sawFallback = false;
        const mo = new MutationObserver(() => {
          if (main?.querySelector('p.empty-state[role="status"]')) sawFallback = true;
        });
        if (main) mo.observe(main, { childList: true, subtree: true });
        const t0 = performance.now();
        const btn = [...document.querySelectorAll('button, a')].find((b) => b.textContent?.trim() === text);
        btn?.click();
        await new Promise<void>((resolve) => {
          const check = () => {
            const cur = main?.querySelector('.view-in > *:not([data-bench-old])');
            if (cur) resolve();
            else requestAnimationFrame(check);
          };
          requestAnimationFrame(check);
        });
        await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        const ms = Math.round(performance.now() - t0);
        mo.disconnect();
        old?.removeAttribute('data-bench-old');
        return { ms, sawFallback, found: Boolean(btn) };
      }, label);
      await page.waitForTimeout(150);
      return res;
    };

    const cold: Array<{ label: string; ms: number; sawFallback: boolean }> = [];
    const warm: Array<{ label: string; ms: number; sawFallback: boolean }> = [];
    for (const { label, from } of steps) {
      await goHome(from);
      const r = await switchTo(label);
      expect(r.found, `找不到入口：${label}`).toBe(true);
      cold.push({ label, ms: r.ms, sawFallback: r.sawFallback });
    }
    for (const { label, from } of steps) {
      await goHome(from);
      const r = await switchTo(label);
      warm.push({ label, ms: r.ms, sawFallback: r.sawFallback });
    }
    console.log(`BENCH page-switch cold: ${cold.map((x) => `${x.label}=${x.ms}ms`).join(' ')}`);
    console.log(`BENCH page-switch warm: ${warm.map((x) => `${x.label}=${x.ms}ms`).join(' ')}`);
    test.info().annotations.push({ type: 'bench', description: JSON.stringify({ cold, warm }) });

    // 切换不应再闪「正在载入…」占位（预取 + 过渡更新后首开也直接呈现）
    expect([...cold, ...warm].filter((x) => x.sawFallback)).toEqual([]);
    // 复开的轻量视图应稳定在百毫秒量级以内（地图 / 统计的挂载计算另见 M95-02）
    const lightWarm = warm.filter((x) => x.label !== '地图' && x.label !== '统计').map((x) => x.ms);
    lightWarm.sort((a, b) => a - b);
    expect(lightWarm[Math.floor(lightWarm.length / 2)]!).toBeLessThan(200);
    // 认知地图复开应命中建图缓存（M95-02：不再每次重算整张地形，此前 4x 降速下约 320ms）
    expect(warm.find((x) => x.label === '地图')!.ms).toBeLessThan(200);
  });

  test('知识库分层加载：总览 → 知识库 → 文档 → 编辑均不闪加载占位', async ({ page }) => {
    test.setTimeout(180_000);
    await waitReady(page);

    // 监测切换期间的加载占位（页面级 .empty-state[role=status] 与编辑器 .docs-editor-loading）
    const startWatch = () =>
      page.evaluate(() => {
        (window as unknown as { __benchFallback?: boolean }).__benchFallback = false;
        const mo = new MutationObserver(() => {
          if (document.querySelector('p.empty-state[role="status"], .docs-editor-loading')) {
            (window as unknown as { __benchFallback?: boolean }).__benchFallback = true;
          }
        });
        mo.observe(document.body, { childList: true, subtree: true });
        (window as unknown as { __benchMo?: MutationObserver }).__benchMo = mo;
      });
    const stopWatch = () =>
      page.evaluate(() => {
        (window as unknown as { __benchMo?: MutationObserver }).__benchMo?.disconnect();
        return Boolean((window as unknown as { __benchFallback?: boolean }).__benchFallback);
      });
    const timed = async (fn: () => Promise<void>, target: string) => {
      const t0 = Date.now();
      await fn();
      await page.locator(target).waitFor({ state: 'visible', timeout: 30_000 });
      return Date.now() - t0;
    };

    // 种子：建库 + 新建文档（走真实 UI，文档数据落在 OPFS/localStorage）
    await page.getByRole('button', { name: '知识库', exact: true }).click();
    await page.locator('.docs-overview').waitFor({ state: 'visible', timeout: 30_000 });
    await page.getByRole('button', { name: '新建知识库' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('名称').fill('性能基准库');
    await dialog.getByRole('button', { name: '新建', exact: true }).click();
    await page.locator('.docs-kb-page').waitFor({ state: 'visible', timeout: 30_000 });
    await page.locator('.docs-rail-new').click();
    await page.getByRole('menu').getByRole('menuitem', { name: '新建文档' }).click();
    await page.locator('.docs-paper').waitFor({ state: 'visible', timeout: 30_000 });
    await page.waitForTimeout(1800); // 文档页空闲预热编辑器

    const timings: Record<string, number> = {};
    await startWatch();
    // 总览停留等 KbPage 空闲预热，再进知识库
    await page.evaluate(() => {
      location.hash = '#/docs';
    });
    await page.locator('.docs-overview').waitFor({ state: 'visible', timeout: 30_000 });
    await page.waitForTimeout(1600);
    timings.kb = await timed(async () => {
      await page.locator('.docs-overview').getByText('性能基准库').first().click();
    }, '.docs-kb-page');
    await page.waitForTimeout(1600); // 知识库首页空闲预热 DocPage
    timings.doc = await timed(async () => {
      await page.locator('.docs-tree-row').first().click();
    }, '.docs-paper');
    await page.waitForTimeout(1800); // 文档页空闲预热 DocEditor
    timings.editor = await timed(async () => {
      await page.getByRole('button', { name: '编辑', exact: true }).click();
    }, '.ProseMirror');
    const sawFallback = await stopWatch();
    console.log(`BENCH docs layered: kb=${timings.kb}ms doc=${timings.doc}ms editor=${timings.editor}ms fallback=${sawFallback}`);
    test.info().annotations.push({ type: 'bench', description: JSON.stringify({ docs: timings, sawFallback }) });

    expect(sawFallback).toBe(false);
    expect(timings.kb!).toBeLessThan(200);
    expect(timings.doc!).toBeLessThan(200);
    expect(timings.editor!).toBeLessThan(300);
  });
});
