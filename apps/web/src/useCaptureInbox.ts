/** 桌面快捷记录收件箱（ADR-0010）：主窗口监听 capture-submit 并排空 Rust 队列，逐条写入本地库 */
import { useEffect, useRef } from 'react';
import { isTauri, tauriInvoke, tauriListen } from './tauri.ts';

export interface CaptureTag {
  key: string;
  name: string;
  count: number;
}

interface Deps {
  createNote: (content: string) => void;
  tags: CaptureTag[];
}

export function useCaptureInbox({ createNote, tags }: Deps): void {
  const createRef = useRef(createNote);
  createRef.current = createNote;

  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    const drain = async () => {
      try {
        const texts = await tauriInvoke<string[]>('take_capture_texts');
        // 队列取出即清空：StrictMode 双调用下第一次排空也必须写入，不能因已清理而丢弃
        for (const text of texts) {
          if (!text.trim()) continue;
          try {
            createRef.current(text);
          } catch {
            // 单条失败不阻塞其余文本；错误提示由 createNote 内部 Toast 承担
          }
        }
      } catch {
        // 命令不可用（例如旧壳）时忽略
      }
    };
    void drain();
    let unlisten: (() => void) | null = null;
    void tauriListen('capture-submit', () => {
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

  useEffect(() => {
    if (!isTauri()) return;
    void tauriInvoke('set_capture_tags', { tags }).catch(() => undefined);
  }, [tags]);
}
