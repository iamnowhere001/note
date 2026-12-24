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
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const steps = 90;
      for (let i = 1; i <= steps; i += 1) {
        window.scrollTo(0, Math.round((maxScroll * i) / steps));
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