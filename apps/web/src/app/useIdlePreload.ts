/** 停留页空闲预热下一层分块（M95-04）：不阻塞当前页；尊重省流量模式，卸载时取消空闲槽。 */
import { useEffect } from 'react';
import { browserIdleSchedule } from './viewPrefetch.ts';

export function useIdlePreload(target: { preload: () => Promise<unknown> }, enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
    return browserIdleSchedule(() => {
      void target.preload().catch(() => undefined);
    });
  }, [target, enabled]);
}
