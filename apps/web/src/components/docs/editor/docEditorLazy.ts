/** 文档编辑器懒加载与文档页空闲预热（M95-04）：DocEditor 约 1MB，进入文档页后再按空闲槽取回。 */
import { useEffect } from 'react';
import { createLazyView } from '../../../app/lazyView.ts';
import { browserIdleSchedule } from '../../../app/viewPrefetch.ts';

const docEditor = createLazyView(() => import('./DocEditor.tsx').then((m) => ({ default: m.DocEditor })), 'DocEditor');
export const DocEditor = docEditor.View;

/** 停留文档页时空闲预热编辑器分块；省流量模式跳过，卸载时取消 */
export function useDocEditorIdlePreload(): void {
  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
    return browserIdleSchedule(() => {
      void docEditor.preload().catch(() => undefined);
    });
  }, []);
}
