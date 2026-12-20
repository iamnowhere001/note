/** 主线程访问 SQLite Worker 的客户端：请求/响应 + 写后队列（fire-and-forget，失败通过 storage 事件上报）。 */
import type { NoteHistoryEntry } from '@note/sync';
import type { SearchHitData, SnapshotData, StoreOp, WorkerRequest, WorkerRequestInput, WorkerResponse } from './sqlite-protocol.ts';

interface PendingCall {
  resolve: (res: WorkerResponse) => void;
  reject: (err: Error) => void;
  isOp: boolean;
}

export class SqliteWorkerClient {
  private readonly worker: Worker;
  private nextId = 1;
  private readonly pending = new Map<number, PendingCall>();
  onStorageEvent: ((full: boolean) => void) | null = null;
  private closed = false;

  constructor() {
    this.worker = new Worker(new URL('./sqlite-worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (ev: MessageEvent<WorkerResponse>) => this.handle(ev.data);
    this.worker.onerror = () => {
      for (const call of this.pending.values()) call.reject(new Error('本地库 Worker 异常'));
      this.pending.clear();
    };
  }

  private handle(res: WorkerResponse): void {
    const call = this.pending.get(res.id);
    if (!call) return;
    this.pending.delete(res.id);
    if (res.ok) {
      if (call.isOp) this.onStorageEvent?.(false);
      call.resolve(res);
    } else {
      this.onStorageEvent?.(res.storageFull);
      call.reject(new Error(res.message));
    }
  }

  private call(req: WorkerRequestInput): Promise<WorkerResponse> {
    if (this.closed) return Promise.reject(new Error('本地库已关闭'));
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, isOp: req.type === 'op' });
      this.worker.postMessage({ ...req, id } as WorkerRequest);
    });
  }

  async init(capacityEntries: number, legacyRaw: string | null): Promise<{ snapshot: SnapshotData; migrated: boolean; capacity: number }> {
    const res = await this.call({ type: 'init', capacityEntries, legacyRaw });
    if (!res.ok || !res.snapshot) throw new Error(res.ok ? '本地库初始化缺少快照' : res.message);
    return { snapshot: res.snapshot, migrated: res.migrated === true, capacity: res.capacity ?? 0 };
  }

  /** 写后队列：立即发往 worker，不阻塞 UI；错误由 onStorageEvent 通知 */
  sendOp(op: StoreOp): void {
    this.call({ type: 'op', op }).then(
      () => undefined,
      () => undefined,
    );
  }

  async search(query: string): Promise<SearchHitData[]> {
    const res = await this.call({ type: 'search', query });
    if (!res.ok) return [];
    return res.hits ?? [];
  }

  async listHistory(noteId: string): Promise<NoteHistoryEntry[]> {
    const res = await this.call({ type: 'history', noteId });
    if (!res.ok) return [];
    return res.history ?? [];
  }

  async addCapacity(entries: number): Promise<number> {
    const res = await this.call({ type: 'addCapacity', entries });
    return res.ok ? (res.capacity ?? 0) : 0;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    try {
      this.worker.postMessage({ id: 0, type: 'close' } satisfies WorkerRequest);
    } catch {
      // ignore
    }
    this.worker.terminate();
    this.pending.clear();
  }
}
