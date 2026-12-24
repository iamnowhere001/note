/** 桌面端 `note://note/<id>` 深链：挂载时与收到唤醒事件时取走待定位笔记 ID 并跳转到该笔记。 */
import { useEffect, useRef } from 'react';
import { isTauri, tauriInvoke, tauriListen } from '../app/tauri.ts';

export function useDesktopLinks(navigate: (hash: string) => void): void {
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    const drain = async () => {
      try {
        const id = await tauriInvoke<string | null>('take_pending_note');
        // 取走即清空；即使组件在 StrictMode 下已清理也算数，不能丢掉这次深链
        if (id) navigateRef.current(`#/note/${encodeURIComponent(id)}`);
      } catch {
        // 旧壳无此命令时忽略
      }
    };
    void drain();
    let unlisten: (() => void) | null = null;
    void tauriListen('deep-link-note', () => {
      void drain();
    }).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);
}