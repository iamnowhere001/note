/** 同步引擎测试共用的假传输与状态工厂 */
import type {
  MutationInput,
  NoteSnapshot,
  PullResponse,
  PushResponse,
  SnapshotResponse,
  SyncResponse,
} from '@note/core';
import type { DocsStore } from './docs-store.ts';
import type { SnapshotRequestOptions } from './docs-sync.ts';
import { SyncEngine, type SyncNotice, type SyncTransport } from './engine.ts';
import { InMemoryStore } from './store.ts';

let seq = 0;
export const newId = () => `id-${(seq += 1).toString().padStart(6, '0')}`;

type PushReply = { status: number; body: PushResponse | { error: string; message: string } };
type PullReply = { status: number; body: PullResponse | { error: string; message: string } };
type SyncReply = { status: number; body: SyncResponse | { error: string; message: string } };

export interface Script {
  onPush?: (mutations: MutationInput[], call: number) => PushReply | Promise<PushReply>;
  onPull?: (after: number, limit: number, call: number) => PullReply;
  onSnapshot?: (after: string | null, limit: number, call: number, opts?: SnapshotRequestOptions) => { status: number; body: SnapshotResponse | { error: string; message: string } };
  onMissingAttachments?: (ids: string[]) => Promise<boolean> | boolean;
  onProgress?: (progress: import('./engine.ts').SyncProgress) => void;
  now?: () => number;
}

const EMPTY_LIMITS = { push: 20, pull: 50 };

export function fakeTransport(script: Script) {
  const calls = {
    push: 0,
    pull: 0,
    sync: 0,
    snapshot: 0,
    pushBodies: [] as MutationInput[][],
    pullArgs: [] as Array<{ after: number; limit: number }>,
    snapshotArgs: [] as Array<{ after: string | null; limit: number }>,
    snapshotOpts: [] as Array<SnapshotRequestOptions | undefined>,
    syncEntities: [] as Array<readonly import('@note/core').SyncEntityType[] | undefined>,
  };

  const runPush = async (mutations: MutationInput[]): Promise<PushReply> => {
    calls.push += 1;
    calls.pushBodies.push(mutations);
    if (!script.onPush) {
      return {
        status: 200,
        body: {
          results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'applied' as const })),
          cursor: 0,
          limits: EMPTY_LIMITS,
        },
      };
    }
    return script.onPush(mutations, calls.push);
  };
  const runPull = (after: number, limit: number): PullReply => {
    calls.pull += 1;
    calls.pullArgs.push({ after, limit });
    if (!script.onPull) {
      return { status: 200, body: { changes: [], nextCursor: after, hasMore: false, minCursor: 0, limits: EMPTY_LIMITS } };
    }
    return script.onPull(after, limit, calls.pull);
  };

  const transport: SyncTransport = {
    // 模拟 Worker 的 POST /api/v1/sync：有 mutation 时先 push，再 pull 一页合并为同一响应
    async sync(_deviceId, mutations, after, limit, entities): Promise<SyncReply> {
      calls.sync += 1;
      calls.syncEntities.push(entities);
      let results: PushResponse['results'] = [];
      if (mutations.length > 0) {
        const pushed = await runPush(mutations);
        if (pushed.status !== 200) return pushed as SyncReply;
        results = (pushed.body as PushResponse).results;
      }
      const pulled = runPull(after, limit);
      if (pulled.status !== 200) return pulled as SyncReply;
      return { status: 200, body: { results, ...(pulled.body as PullResponse) } };
    },
    async snapshot(after, limit, opts) {
      calls.snapshot += 1;
      calls.snapshotArgs.push({ after, limit });
      calls.snapshotOpts.push(opts);
      if (!script.onSnapshot) {
        return { status: 200, body: { notes: [], setting: null, nextAfter: null, hasMore: false, snapshotCursor: 0, limits: EMPTY_LIMITS } };
      }
      return script.onSnapshot(after, limit, calls.snapshot, opts);
    },
  };
  return { transport, calls };
}

export function snap(id: string, over: Partial<NoteSnapshot> = {}): NoteSnapshot {
  return {
    id,
    content: '正文',
    createdAt: 1,
    clientCreatedAt: 1,
    updatedAt: 10,
    pinned: false,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    rev: 1,
    ...over,
  };
}

export function engineWith(script: Script, store = new InMemoryStore(), docsStore?: DocsStore) {
  const notices: SyncNotice[] = [];
  const { transport, calls } = fakeTransport(script);
  let now = 1_766_100_000_000;
  const engine = new SyncEngine({
    store,
    ...(docsStore ? { docsStore } : {}),
    transport,
    deviceId: 'dev-test-01',
    now: script.now ?? (() => now),
    newId,
    onNotice: (n) => notices.push(n),
    ...(script.onMissingAttachments ? { onMissingAttachments: script.onMissingAttachments } : {}),
    ...(script.onProgress ? { onProgress: script.onProgress } : {}),
  });
  return { engine, store, calls, notices, setNow: (t: number) => (now = t) };
}