/** 视图预取计划与空闲调度（M95-01）：纯逻辑可单测；App 负责传入平台判断与真实的视图预取函数。 */
import type { PrefetchableView } from './lazyViews.ts';

/** Web 端空闲时预取的轻量视图（不含统计 / 知识库 / 设置这些大分块，它们在悬停意图或点击时才取） */
export const LIGHT_PREFETCH_VIEWS: readonly PrefetchableView[] = ['review', 'weekly', 'random', 'map', 'learn', 'trash'];
/** 桌面端资源在本地，空闲时全量预取 */
export const FULL_PREFETCH_VIEWS: readonly PrefetchableView[] = [
  ...LIGHT_PREFETCH_VIEWS,
  'stats',
  'docs',
  'settings',
  'conflicts',
  'capsules',
  'onthisday',
];

export interface PrefetchEnv {
  desktop: boolean;
  saveData: boolean;
}

/** 省流量 / 2G 网络不空闲预取（用户悬停或点击时仍会按意图预取） */
export function prefetchPlan(env: PrefetchEnv): readonly PrefetchableView[] {
  if (env.saveData) return [];
  return env.desktop ? FULL_PREFETCH_VIEWS : LIGHT_PREFETCH_VIEWS;
}

export type IdleSchedule = (task: () => void) => () => void;

export interface IdlePrefetchOptions {
  preload: (id: PrefetchableView) => Promise<unknown>;
  idle: IdleSchedule;
  /** 每个空闲槽最多预取几个（默认 1：分块逐个解析，避免多个大模块同时求值卡主线程） */
  perSlot?: number;
}

/** 按空闲槽逐个预取；返回取消函数（组件卸载或换平台时停止后续预取） */
export function scheduleIdlePrefetch(plan: readonly PrefetchableView[], opts: IdlePrefetchOptions): () => void {
  const perSlot = Math.max(1, opts.perSlot ?? 1);
  if (plan.length === 0) return () => undefined;
  let cancelled = false;
  let cancelPending: (() => void) | null = null;
  let index = 0;
  const step = () => {
    cancelPending = null;
    if (cancelled || index >= plan.length) return;
    const end = Math.min(plan.length, index + perSlot);
    for (; index < end; index += 1) {
      try {
        void opts.preload(plan[index]!).catch(() => undefined);
      } catch {
        // 预取失败不影响正常使用：点击导航时视图组件会再次触发加载
      }
    }
    if (index < plan.length) cancelPending = opts.idle(step);
  };
  cancelPending = opts.idle(step);
  return () => {
    cancelled = true;
    cancelPending?.();
    cancelPending = null;
  };
}

/** 浏览器默认空闲调度：requestIdleCallback（带超时兜底），不支持时退回 setTimeout */
export function browserIdleSchedule(task: () => void): () => void {
  const w = window as Window & {
    requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (typeof w.requestIdleCallback === 'function' && typeof w.cancelIdleCallback === 'function') {
    const id = w.requestIdleCallback(task, { timeout: 3000 });
    return () => w.cancelIdleCallback?.(id);
  }
  const id = window.setTimeout(task, 400);
  return () => window.clearTimeout(id);
}