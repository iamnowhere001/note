/** 视图预取（M95-01）：意图预取（指针 / 聚焦 / 触摸带 data-view-prefetch 的入口）+ 就绪后按平台策略空闲预取。 */
import { useEffect } from 'react';
import { preloadView, type PrefetchableView } from './lazyViews.ts';
import { preloadSearchOverlay } from './searchPreload.ts';
import { ANDROID_IDLE_TIMEOUT_MS, browserIdleSchedule, prefetchPlan, scheduleIdlePrefetch } from './viewPrefetch.ts';

export interface ViewPrefetchPlatform {
  desktop: boolean;
  android: boolean;
}

export function useViewPrefetch(ready: boolean, platform: ViewPrefetchPlatform): void {
  const { desktop, android } = platform;
  // 意图预取：悬停 / 聚焦 / 触摸入口时立即加载对应视图分块（调用是幂等的）
  useEffect(() => {
    const onIntent = (e: Event) => {
      const target = e.target;
      const el = target instanceof Element ? target.closest('[data-view-prefetch]') : null;
      const id = el?.getAttribute('data-view-prefetch');
      if (id) void preloadView(id as PrefetchableView);
    };
    document.addEventListener('pointerover', onIntent, { capture: true, passive: true });
    document.addEventListener('pointerdown', onIntent, { capture: true, passive: true });
    document.addEventListener('focusin', onIntent, true);
    document.addEventListener('touchstart', onIntent, { capture: true, passive: true });
    return () => {
      document.removeEventListener('pointerover', onIntent, true);
      document.removeEventListener('pointerdown', onIntent, true);
      document.removeEventListener('focusin', onIntent, true);
      document.removeEventListener('touchstart', onIntent, true);
    };
  }, []);

  // 空闲预取：桌面端本地资源全量；Web 端只预取轻量视图（大分块留给悬停意图），省流量 / 2G 不预取
  useEffect(() => {
    if (!ready) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    const saveData = Boolean(conn?.saveData) || conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g';
    if (saveData) return;
    // 搜索浮层最常用（⌘K）：先于其它视图预热一个空闲槽，打开后立刻聚焦输入框；失败不影响正常懒加载
    const cancelSearch = browserIdleSchedule(() => {
      void preloadSearchOverlay().catch(() => undefined);
    });
    const cancelViews = scheduleIdlePrefetch(prefetchPlan({ desktop, saveData, android }), {
      preload: preloadView,
      // Android 壳把空闲槽再往后放：首屏交互 / 输入优先，避免启动后立刻解析视图分块（M186-01）
      idle: (task) => browserIdleSchedule(task, android ? ANDROID_IDLE_TIMEOUT_MS : 3000),
    });
    return () => {
      cancelSearch();
      cancelViews();
    };
  }, [ready, desktop, android]);
}
