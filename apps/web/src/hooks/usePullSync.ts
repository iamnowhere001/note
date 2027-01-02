/** Android 笔记流下拉触发同步（M197-01）：仅在 .feed-scroll 顶部单指下拉时响应，不拦截常规滚动。 */
import { useEffect, useRef, useState } from 'react';
import { isAndroidShell } from '../app/runtime.ts';
import { pullSyncOffset, shouldTriggerPullSync } from '../app/pullSync.ts';

export type PullSyncPhase = 'idle' | 'pull' | 'ready' | 'syncing';

interface Options {
  /** 仅在已登录且开启云同步时响应 */
  enabled: boolean;
  onSync: () => Promise<void> | void;
}

export function usePullSync({ enabled, onSync }: Options): { phase: PullSyncPhase; offset: number } {
  const [phase, setPhase] = useState<PullSyncPhase>('idle');
  const [offset, setOffset] = useState(0);
  const onSyncRef = useRef(onSync);
  onSyncRef.current = onSync;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  useEffect(() => {
    if (!isAndroidShell()) return;
    let startY: number | null = null;
    let raw = 0;
    let active = false;

    const scrollerAt = (target: EventTarget | null): HTMLElement | null => {
      if (!(target instanceof Element)) return null;
      return target.closest<HTMLElement>('.feed-scroll');
    };
    const onStart = (e: TouchEvent) => {
      active = false;
      if (!enabledRef.current || e.touches.length !== 1) return;
      if (document.documentElement.classList.contains('mobile-sheet-open')) return;
      const scroller = scrollerAt(e.target);
      if (!scroller || scroller.scrollTop > 0) return;
      startY = e.touches[0]!.clientY;
      raw = 0;
      active = true;
    };
    const onMove = (e: TouchEvent) => {
      if (!active || startY === null || e.touches.length !== 1) return;
      const delta = e.touches[0]!.clientY - startY;
      if (delta <= 0) {
        raw = 0;
        setOffset(0);
        setPhase('idle');
        return;
      }
      // 越过起点后拦截系统 overscroll，避免与浏览器下拉刷新同时触发
      if (delta > 6) e.preventDefault();
      raw = delta;
      const next = pullSyncOffset(delta);
      setOffset(next);
      setPhase(shouldTriggerPullSync(raw) ? 'ready' : 'pull');
    };
    const finish = (allowTrigger: boolean) => {
      if (!active) return;
      const trigger = allowTrigger && shouldTriggerPullSync(raw);
      active = false;
      raw = 0;
      startY = null;
      if (!trigger) {
        setOffset(0);
        setPhase('idle');
        return;
      }
      setOffset(0);
      setPhase('syncing');
      const run = onSyncRef.current();
      void Promise.resolve(run).finally(() => {
        // 同步完成后短暂显示指示，再收起，避免一闪而过
        window.setTimeout(() => setPhase('idle'), 260);
      });
    };
    const onEnd = () => finish(true);
    const onCancel = () => finish(false);

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onCancel, { passive: true });
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onCancel);
    };
  }, []);

  return { phase, offset };
}
