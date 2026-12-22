/** 同步引擎测试共用的假传输与状态工厂 */
import type { MutationInput, NoteSnapshot, PullResponse, PushResponse, SnapshotResponse } from '@note/core';
import { SyncEngine, type SyncNotice, type SyncTransport } from './engine.ts';
import { InMemoryStore } from './store.ts';

let seq = 0;
export const newId = () => `id-${(seq += 1).toString().padStart(6, '0')}`;

export interface Script {
  onPush?: (mutations: MutationInput[], call: number) => { status: number; body: PushResponse | { error: string; message: string } } | Promise<{ status: number; body: PushResponse | { error: string; message: string } }>;
  onPull?: (after: number, limit: number, call: number) => { status: number; body: PullResponse | { error: string; message: string } };
  onSnapshot?: (after: string | null, limit: number, call: number) => { status: number; body: SnapshotResponse | { error: string; message: string } };
  isAttachmentReady?: (ids: string[]) => boolean;
  now?: () => number;
}

export function fakeTransport(script: Script) {
  const calls = { push: 0, pull: 0, snapshot: 0, pushBodies: [] as MutationInput[][], pullArgs: [] as Array<{ after: number; limit: number }>, snapshotArgs: [] as Array<{ after: string | null; limit: number }> };
  const transport: SyncTransport = {
    async push(_deviceId, mutations) {
      calls.push += 1;
      calls.pushBodies.push(mutations);
      if (!script.onPush) {
        return { status: 200, body: { results: mutations.map((m) => ({ mutationId: m.mutationId, status: 'applied' as const })), cursor: 0, limits: { push: 20, pull: 50 } } };
      }
      return script.onPush(mutations, calls.push);
    },
    async pull(after, limit) {
      calls.pull += 1;
      calls.pullArgs.push({ after, limit });
      if (!script.onPull) return { status: 200, body: { changes: [], nextCursor: after, hasMore: false, minCursor: 0, limits: { push: 20, pull: 50 } } };
      return script.onPull(after, limit, calls.pull);
    },
    async snapshot(after, limit) {
      calls.snapshot += 1;
      calls.snapshotArgs.push({ after, limit });
      if (!script.onSnapshot) {
        return { status: 200, body: { notes: [], setting: null, nextAfter: null, hasMore: false, snapshotCursor: 0, limits: { push: 20, pull: 50 } } };
      }
      return script.onSnapshot(after, limit, calls.snapshot);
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

export function engineWith(script: Script, store = new InMemoryStore()) {
  const notices: SyncNotice[] = [];
  const { transport, calls } = fakeTransport(script);
  let now = 1_766_100_000_000;
  const engine = new SyncEngine({
    store,
    transport,
    deviceId: 'dev-test-01',
    now: script.now ?? (() => now),
    newId,
    onNotice: (n) => notices.push(n),
    ...(script.isAttachmentReady ? { isAttachmentReady: script.isAttachmentReady } : {}),
  });
  return { engine, store, calls, notices, setNow: (t: number) => (now = t) };
}
