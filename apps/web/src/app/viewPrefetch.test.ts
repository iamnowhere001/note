import { describe, expect, it, vi } from 'vitest';
import type { PrefetchableView } from './lazyViews.ts';
import {
  FULL_PREFETCH_VIEWS,
  LIGHT_PREFETCH_VIEWS,
  MOBILE_PREFETCH_VIEWS,
  prefetchPlan,
  scheduleIdlePrefetch,
  type IdleSchedule,
} from './viewPrefetch.ts';

function manualIdle() {
  const scheduled: Array<() => void> = [];
  const idle: IdleSchedule = (task) => {
    scheduled.push(task);
    return () => {
      const i = scheduled.indexOf(task);
      if (i >= 0) scheduled.splice(i, 1);
    };
  };
  const runNext = () => {
    const task = scheduled.shift();
    task?.();
  };
  return { scheduled, idle, runNext };
}

describe('视图预取计划', () => {
  it('Web 端空闲只预取轻量视图，不含统计 / 知识库 / 设置大分块', () => {
    const plan = prefetchPlan({ desktop: false, saveData: false });
    expect(plan).toEqual(LIGHT_PREFETCH_VIEWS);
    expect(plan).not.toContain('stats');
    expect(plan).not.toContain('docs');
    expect(plan).not.toContain('settings');
  });

  it('桌面端空闲全量预取', () => {
    expect(prefetchPlan({ desktop: true, saveData: false })).toEqual(FULL_PREFETCH_VIEWS);
    expect(FULL_PREFETCH_VIEWS).toEqual(expect.arrayContaining(['stats', 'docs', 'settings']));
  });

  it('Android 壳只预取小分块（复盘/随机/周回顾），不走桌面全量也不带思维工具', () => {
    const plan = prefetchPlan({ desktop: true, saveData: false, android: true });
    expect(plan).toEqual(MOBILE_PREFETCH_VIEWS);
    expect(plan).toEqual(['review', 'random', 'weekly']);
    expect(plan).not.toContain('learn');
    expect(plan).not.toContain('stats');
    expect(plan).not.toContain('docs');
    expect(plan).not.toContain('settings');
  });

  it('省流量模式不空闲预取', () => {
    expect(prefetchPlan({ desktop: true, saveData: true })).toEqual([]);
    expect(prefetchPlan({ desktop: false, saveData: true })).toEqual([]);
    expect(prefetchPlan({ desktop: true, saveData: true, android: true })).toEqual([]);
  });
});

describe('空闲预取调度', () => {
  it('每个空闲槽只预取一个视图，逐个预约下一次', () => {
    const idle = manualIdle();
    const preload = vi.fn<(id: PrefetchableView) => Promise<unknown>>(() => Promise.resolve());
    const plan: PrefetchableView[] = ['review', 'weekly', 'random'];
    const cancel = scheduleIdlePrefetch(plan, { preload, idle: idle.idle });

    expect(preload).not.toHaveBeenCalled();
    expect(idle.scheduled).toHaveLength(1);
    idle.runNext();
    expect(preload).toHaveBeenCalledTimes(1);
    expect(preload).toHaveBeenLastCalledWith('review');
    expect(idle.scheduled).toHaveLength(1);
    idle.runNext();
    idle.runNext();
    expect(preload.mock.calls.map((c) => c[0])).toEqual(['review', 'weekly', 'random']);
    expect(idle.scheduled).toHaveLength(0);
    cancel();
  });

  it('取消后不再继续预取，也不影响已经发出的那次', () => {
    const idle = manualIdle();
    const preload = vi.fn<(id: PrefetchableView) => Promise<unknown>>(() => Promise.resolve());
    const cancel = scheduleIdlePrefetch(['review', 'weekly'], { preload, idle: idle.idle });
    idle.runNext();
    expect(preload).toHaveBeenCalledTimes(1);
    expect(idle.scheduled).toHaveLength(1);
    cancel();
    expect(idle.scheduled).toHaveLength(0);
    expect(preload).toHaveBeenCalledTimes(1);
  });

  it('预取同步抛错或异步失败都不打断后续调度', async () => {
    const idle = manualIdle();
    const preload = vi
      .fn<(id: PrefetchableView) => Promise<unknown>>()
      .mockImplementationOnce(() => {
        throw new Error('同步失败');
      })
      .mockRejectedValueOnce(new Error('异步失败'))
      .mockResolvedValue(undefined);
    const cancel = scheduleIdlePrefetch(['review', 'weekly', 'random'], { preload, idle: idle.idle });
    idle.runNext();
    expect(idle.scheduled).toHaveLength(1);
    idle.runNext();
    expect(idle.scheduled).toHaveLength(1);
    idle.runNext();
    await Promise.resolve();
    expect(preload.mock.calls.map((c) => c[0])).toEqual(['review', 'weekly', 'random']);
    cancel();
  });

  it('空计划不预约任何空闲任务', () => {
    const idle = manualIdle();
    const preload = vi.fn<(id: PrefetchableView) => Promise<unknown>>(() => Promise.resolve());
    const cancel = scheduleIdlePrefetch([], { preload, idle: idle.idle });
    expect(idle.scheduled).toHaveLength(0);
    expect(preload).not.toHaveBeenCalled();
    cancel();
  });
});
