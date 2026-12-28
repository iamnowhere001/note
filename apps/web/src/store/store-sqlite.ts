/** Web 主路径本地库：内存镜像 + SQLite Worker 的 OPFS sahpool 持久化。 */
import { MirrorNoteStore } from './mirror-store.ts';
import type { SnapshotData } from './sqlite-protocol.ts';
import type { SqliteWorkerClient } from './worker-client.ts';

export class SqliteNoteStore extends MirrorNoteStore {
  readonly kind = 'sqlite' as const;
  private readonly client: SqliteWorkerClient;

  constructor(client: SqliteWorkerClient, snapshot: SnapshotData) {
    super(snapshot);
    this.client = client;
    // Worker 写后队列上报 storageFull → 界面 StorageFullBanner（E6：配额不足要显式提示，不静默丢数据）
    client.onStorageEvent = (full) => this.setFull(full);
    this.setTransport({
      sendOp: (op) => client.sendOp(op),
      search: (query) => client.search(query),
      searchDocs: (query) => client.searchDocs(query),
      listHistory: (noteId) => client.listHistory(noteId),
      docHistory: (docId) => client.docHistory(docId),
    });
  }

  addCapacity(entries: number): Promise<number> {
    return this.client.addCapacity(entries);
  }

  close(): void {
    this.client.close();
  }
}
