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
    this.setTransport({
      sendOp: (op) => client.sendOp(op),
      search: (query) => client.search(query),
    });
  }

  addCapacity(entries: number): Promise<number> {
    return this.client.addCapacity(entries);
  }

  close(): void {
    this.client.close();
  }
}
