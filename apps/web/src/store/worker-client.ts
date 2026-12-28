/** 主线程访问 SQLite Worker 的客户端：请求/响应 + 写后队列（fire-and-forget，失败通过 storage 事件上报）。 */
import type { DocHistoryEntry, NoteHistoryEntry } from '@note/sync';
import type { DocSearchHitData, SearchHitData, SnapshotData, StoreOp, WorkerRequest, WorkerRequestInput, WorkerResponse } from './sqlite-protocol.ts';

interface PendingCall {
  resolve: (res: WorkerResponse) => void;
  reject: (err: Error) => void;
  isOp: boolean;
}

/** SQLite Worker 的最小端口：便于在单测中注入假 Worker，而不启动真实 sqlite-wasm。 */
export interface SqliteWorkerPort {
  onmessage: ((ev: MessageEvent<WorkerResponse>) => void) | null;
  onerror: ((ev: ErrorEvent) => void) | null;
  postMessage(message: WorkerRequest): void;
  terminate(): void;
}

export class SqliteWorkerClient {
  private readonly worker: SqliteWorkerPort;
  private nextId = 1;
  private readonly pending = new Map<number, PendingCall>();
  private readonly opQueue: StoreOp[] = [];
  private flushScheduled = false;
  onStorageEvent: ((full: boolean) => void) | null = null;
  private closed = false;

  constructor(port?: SqliteWorkerPort) {
    this.worker = port ?? new Worker(new URL('./sqlite-worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (ev) => this.handle(ev.data);
    this.worker.onerror = () => {
      this.rejectPending('本地库 Worker 异常');
    };
  }

  private rejectPending(message: string): void {
    const err = new Error(message);
    for (const call of this.pending.values()) call.reject(err);
    this.pending.clear();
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

  private post(req: WorkerRequestInput): Promise<WorkerResponse> {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, isOp: req.type === 'op' });
      this.worker.postMessage({ ...req, id } as WorkerRequest);
    });
  }

  private call(req: WorkerRequestInput): Promise<WorkerResponse> {
    if (this.closed) return Promise.reject(new Error('本地库已关闭'));
    // 写后队列尚未冲刷时，先按顺序把积压写操作发出，保证「写后立即读/搜」不越过写操作
    if (req.type !== 'batch' && this.opQueue.length > 0) this.flushOpsNow();
    return this.post(req);
  }

  /** 同一事件循环（微任务窗口）内的多条写入合并为一次 Worker batch 请求 */
  private flushOpsNow(): void {
    this.flushScheduled = false;
    if (this.closed || this.opQueue.length === 0) return;
    const ops = this.opQueue.splice(0, this.opQueue.length);
    void this.post({ type: 'batch', ops }).then(
      (res) => {
        if (!res.ok) return;
        for (const result of res.results ?? []) {
          this.onStorageEvent?.(result.ok ? false : result.storageFull);
        }
      },
      () => undefined,
    );
  }

  async init(capacityEntries: number, legacyRaw: string | null): Promise<{ snapshot: SnapshotData; migrated: boolean; capacity: number }> {
    const res = await this.call({ type: 'init', capacityEntries, legacyRaw });
    if (!res.ok || !res.snapshot) throw new Error(res.ok ? '本地库初始化缺少快照' : res.message);
    return { snapshot: res.snapshot, migrated: res.migrated === true, capacity: res.capacity ?? 0 };
  }

  /** 写后队列：立即入队、微任务内合并发往 worker，不阻塞 UI；错误由 onStorageEvent 通知 */
  sendOp(op: StoreOp): void {
    if (this.closed) return;
    this.opQueue.push(op);
    if (this.flushScheduled) return;
    this.flushScheduled = true;
    queueMicrotask(() => {
      if (!this.flushScheduled) return;
      this.flushOpsNow();
    });
  }

  async search(query: string): Promise<SearchHitData[]> {
    const res = await this.call({ type: 'search', query });
    if (!res.ok) return [];
    return res.hits ?? [];
  }

  async searchDocs(query: string): Promise<DocSearchHitData[]> {
    const res = await this.call({ type: 'searchDocs', query });
    if (!res.ok) return [];
    return res.docHits ?? [];
  }

  async listHistory(noteId: string): Promise<NoteHistoryEntry[]> {
    const res = await this.call({ type: 'history', noteId });
    if (!res.ok) return [];
    return res.history ?? [];
  }

  async docHistory(docId: string): Promise<DocHistoryEntry[]> {
    const res = await this.call({ type: 'docHistory', docId });
    if (!res.ok) return [];
    return res.docHistory ?? [];
  }

  async addCapacity(entries: number): Promise<number> {
    const res = await this.call({ type: 'addCapacity', entries });
    return res.ok ? (res.capacity ?? 0) : 0;
  }

  close(): void {
    if (this.closed) return;
    // 已入队但尚未冲刷的写操作先送出，再关闭 worker，避免退出前丢掉同 tick 的写入
    if (this.opQueue.length > 0) this.flushOpsNow();
    this.closed = true;
    this.rejectPending('本地库已关闭');
    try {
      this.worker.postMessage({ id: 0, type: 'close' } satisfies WorkerRequest);
    } catch {
      // ignore
    }
    this.worker.terminate();
  }
}
