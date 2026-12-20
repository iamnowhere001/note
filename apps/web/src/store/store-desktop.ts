/**
 * 桌面端本地库：内存镜像 + Tauri 命令（Rust actor 持有 rusqlite 单写者）。
 * 写后队列立即 invoke('db_exec')，搜索走 invoke('db_search')；默认 origin = 'local'（离线本地模式）。
 */
import { MirrorNoteStore } from './mirror-store.ts';
import type { NoteHistoryEntry } from '@note/sync';
import type { WebNoteStore } from './web-store.ts';
import type { SearchResult } from './web-store.ts';
import type { SnapshotData, StoreOp } from './sqlite-protocol.ts';
import { tauriInvoke } from '../app/tauri.ts';

interface ExecResponse {
  ok: boolean;
  storageFull: boolean;
  message: string;
  cleared: number | null;
}

export function isDesktopStore(store: WebNoteStore): store is DesktopNoteStore {
  return store.kind === 'desktop';
}

export class DesktopNoteStore extends MirrorNoteStore {
  readonly kind = 'desktop' as const;
  /** 这份库对应的 origin：`local` 或规范化后的 Worker 地址 */
  readonly origin: string;

  constructor(snapshot: SnapshotData, origin = 'local') {
    super(snapshot);
    this.origin = origin;
    this.setTransport({
      sendOp: (op) => {
        void this.persist(op);
      },
      search: (query) => tauriInvoke<SearchResult[]>('db_search', { query }),
      listHistory: (noteId) => tauriInvoke<NoteHistoryEntry[]>('db_history', { noteId }),
    });
  }

  private async persist(op: StoreOp): Promise<void> {
    try {
      const res = await tauriInvoke<ExecResponse>('db_exec', { op });
      this.setFull(!res.ok && res.storageFull);
    } catch {
      // IPC 异常不打断输入；本地内存镜像仍保留内容，下次写入会继续尝试
    }
  }

  close(): void {
    // Rust actor 随应用退出自然关闭
  }
}
