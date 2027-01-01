/** 桌面快捷记录收件箱（ADR-0010）：主窗口监听 capture-submit 并排空 Rust 队列，逐条写入本地库 */
import { useEffect, useRef } from 'react';
import { tauriInvoke, tauriListen } from '../app/tauri.ts';
import { runtimeCapabilities } from '../app/runtime.ts';

export interface CaptureTag {
  key: string;
  name: string;
  count: number;
}

export interface CaptureItem {
  text: string;
  attachmentIds?: string[];
}

/** 排空快捷小窗队列并写入本地库；非桌面壳（Android / Web 无快捷小窗）直接返回，不发 IPC */
export async function drainCaptureInbox(
  createNote: (content: string, attachmentIds?: string[]) => void,
): Promise<void> {
  if (!runtimeCapabilities().captureWindow) return;
  try {
    let items: CaptureItem[];
    try {
      items = await tauriInvoke<CaptureItem[]>('take_capture_items');
    } catch {
      // 旧壳兼容：只回传纯文本队列
      items = (await tauriInvoke<string[]>('take_capture_texts')).map((text) => ({ text }));
    }
    // 队列取出即清空：StrictMode 双调用下第一次排空也必须写入，不能因已清理而丢弃
    for (const item of items) {
      const text = (item.text ?? '').trim();
      const ids = Array.isArray(item.attachmentIds) ? item.attachmentIds : [];
      if (!text && ids.length === 0) continue;
      try {
        createNote(text, ids);
      } catch {
        // 单条失败不阻塞其余文本；错误提示由 createNote 内部 Toast 承担
      }
    }
  } catch {
    // 命令不可用（例如旧壳）时忽略
  }
}

let lastCaptureTags = '';

/** 把标签列表同步给快捷小窗（内容变化才跨 IPC 序列化）；非桌面壳直接返回 */
export function syncCaptureTags(tags: CaptureTag[]): void {
  if (!runtimeCapabilities().captureWindow) return;
  const signature = JSON.stringify(tags);
  if (signature === lastCaptureTags) return;
  lastCaptureTags = signature;
  void tauriInvoke('set_capture_tags', { tags }).catch(() => undefined);
}

/** 仅供单测：重置标签同步去重缓存 */
export function resetCaptureTagsCache(): void {
  lastCaptureTags = '';
}

interface Deps {
  createNote: (content: string, attachmentIds?: string[]) => void;
  tags: CaptureTag[];
}

export function useCaptureInbox({ createNote, tags }: Deps): void {
  const createRef = useRef(createNote);
  createRef.current = createNote;

  useEffect(() => {
    if (!runtimeCapabilities().captureWindow) return;
    let disposed = false;
    const drain = () => {
      void drainCaptureInbox((text, ids) => createRef.current(text, ids));
    };
    drain();
    let unlisten: (() => void) | null = null;
    void tauriListen('capture-submit', () => {
      drain();
    }).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  // 标签列表每次写入都会重算成新数组：只有内容真的变了才跨 IPC 同步给快捷小窗，避免每次保存都序列化整份标签
  useEffect(() => syncCaptureTags(tags), [tags]);
}
