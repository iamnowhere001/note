/**
 * 客户端同步引擎（纯 TS，不依赖网络实现；v3.0 §6.3–6.8）。
 *
 * 状态机（每张卡片）：
 *   serverRev      最近一次服务端确认的版本
 *   dirty          有未同步的本地改动
 *   localEditSeq   本地编辑序号（单调递增，用来判断 push 期间是否又有新编辑）
 *
 * 不变量：
 *   - 重试永远用同一个 mutationId（服务端据此幂等）
 *   - push 期间的并发本地编辑不被覆盖：保留本地字段，仅把 serverRev 前进到结果里的 rev，下一轮再推
 *   - 拉取时若本地 dirty，不覆盖本地，也不推进 serverRev（把旧 base 交给服务端做三方合并）
 *   - conflict / gone 的冲突副本以「干净」状态落地（serverRev=副本 rev）；本地更新的编辑转移到副本上继续 dirty
 */
import {
  MAX_PULL_LIMIT,
  MAX_PUSH_LIMIT,
  DEFAULT_PULL_LIMIT,
  DEFAULT_PUSH_LIMIT,
  normalizeClientCreatedAt,
  type MutationInput,
  type PullChange,
  type PullResponse,
  type PushResponse,
  type PushResult,
  type SettingState,
} from '@note/core';
import { applyNoteResult, applySettingResult, type ApplyContext, type SyncNotice } from './apply.ts';
import {
  ensurePending,
  noteFromSnapshot,
  toNoteMutation,
  type LocalNote,
  type LocalSetting,
  type NoteStore,
  type PendingMutation,
  type SyncMeta,
} from './store.ts';

export { AuthError, ProtocolError } from './errors.ts';
import { AuthError, ProtocolError } from './errors.ts';
export interface HttpResult<T> {
  status: number;
  body: T;
}

export interface SyncTransport {
  push(deviceId: string, mutations: MutationInput[]): Promise<HttpResult<PushResponse | { error: string; message: string }>>;
  pull(after: number, limit: number): Promise<HttpResult<PullResponse | { error: string; message: string }>>;
  maintenance?(): Promise<HttpResult<unknown>>;
}

export type { SyncNotice } from './apply.ts';

export interface EngineOptions {
  store: NoteStore;
  transport: SyncTransport;
  deviceId: string;
  now?: () => number;
  newId: () => string;
  onNotice?: (notice: SyncNotice) => void;
  /** 附件是否已全部上传成功；未就绪的卡片保持 dirty 但跳过选批（默认全部就绪） */
  isAttachmentReady?: (attachmentIds: string[]) => boolean;
}

export interface SyncSummary {
  pushed: number;
  pulled: number;
  conflicts: number;
  remainingDirty: number;
  needsRetry: boolean;
}

const MAINTENANCE_EVERY_MS = 24 * 60 * 60 * 1000;
const RESTORE_AFTER = 20;

export class SyncEngine {
  readonly store: NoteStore;
  private readonly transport: SyncTransport;
  private readonly deviceId: string;
  private readonly now: () => number;
  private readonly newId: () => string;
  private readonly onNotice: (notice: SyncNotice) => void;
  private readonly isAttachmentReady: (attachmentIds: string[]) => boolean;
  /** 本次运行中校验失败（invalid）的卡片，跳过直到内容再次变化 */
  private readonly blocked = new Set<string>();
  private readonly applyCtx: ApplyContext;

  constructor(opts: EngineOptions) {
    this.store = opts.store;
    this.transport = opts.transport;
    this.deviceId = opts.deviceId;
    this.now = opts.now ?? (() => Date.now());
    this.newId = opts.newId;
    this.onNotice = opts.onNotice ?? (() => {});
    this.isAttachmentReady = opts.isAttachmentReady ?? (() => true);
    this.applyCtx = {
      store: this.store,
      now: this.now,
      notify: this.onNotice,
      block: (id) => this.blocked.add(id),
      unblock: (id) => this.blocked.delete(id),
    };
  }

  /** 本地新建卡片（可指定原始 createdAt，用于导入保留 flomo 时间） */
  createNote(
    input: Partial<Pick<LocalNote, 'content' | 'pinned' | 'attachmentIds' | 'createdAt'>> = {},
  ): LocalNote {
    const now = this.now();
    const rawCreatedAt = input.createdAt ?? now;
    const createdAt = normalizeClientCreatedAt(rawCreatedAt, now);
    const note: LocalNote = {
      id: this.newId(),
      content: input.content ?? '',
      createdAt,
      clientCreatedAt: rawCreatedAt,
      updatedAt: now,
      pinned: input.pinned ?? false,
      deletedAt: null,
      conflictOf: null,
      attachmentIds: input.attachmentIds ? [...input.attachmentIds] : [],
      serverRev: 0,
      dirty: true,
      localEditSeq: 1,
      neverSynced: true,
    };
    this.store.putNote(note);
    this.blocked.delete(note.id);
    return note;
  }

  /** 本地编辑（正文 / 置顶 / 回收站 / 附件）。无实际变化返回原卡片。 */
  editNote(
    id: string,
    patch: Partial<Pick<LocalNote, 'content' | 'pinned' | 'deletedAt' | 'attachmentIds'>>,
  ): LocalNote {
    const note = this.store.getNote(id);
    if (!note) throw new Error(`卡片不存在：${id}`);
    const now = this.now();
    const changed =
      (patch.content !== undefined && patch.content !== note.content) ||
      (patch.pinned !== undefined && patch.pinned !== note.pinned) ||
      (patch.deletedAt !== undefined && patch.deletedAt !== note.deletedAt) ||
      (patch.attachmentIds !== undefined &&
        JSON.stringify(patch.attachmentIds) !== JSON.stringify(note.attachmentIds));
    if (!changed) return note;
    const next: LocalNote = {
      ...note,
      ...(patch.content !== undefined ? { content: patch.content } : {}),
      ...(patch.pinned !== undefined ? { pinned: patch.pinned } : {}),
      ...(patch.deletedAt !== undefined ? { deletedAt: patch.deletedAt } : {}),
      ...(patch.attachmentIds !== undefined ? { attachmentIds: [...patch.attachmentIds] } : {}),
      updatedAt: now,
      dirty: true,
      localEditSeq: note.localEditSeq + 1,
    };
    this.store.putNote(next);
    this.blocked.delete(id);
    return next;
  }

  setSetting(value: Record<string, unknown>): LocalSetting {
    const cur = this.store.getSetting();
    if (cur && JSON.stringify(cur.value) === JSON.stringify(value)) return cur;
    const next: LocalSetting = {
      value,
      serverRev: cur?.serverRev ?? 0,
      dirty: true,
      localEditSeq: (cur?.localEditSeq ?? 0) + 1,
      pending: cur?.pending ?? null,
    };
    this.store.putSetting(next);
    return next;
  }

  /** 一次完整同步：先 push 所有 dirty（每批 ≤ pushLimit，直到清空或需要重试），再 pull 到最新，最后按需维护。 */
  async syncOnce(): Promise<SyncSummary> {
    let pushed = 0;
    let conflicts = 0;
    let needsRetry = false;

    // push：最多 50 轮防止意外死循环
    for (let round = 0; round < 50; round += 1) {
      const meta = this.store.getMeta();
      const dirty = this.store
        .listDirtyNotes()
        .filter((n) => !this.blocked.has(n.id))
        .filter((n) => n.attachmentIds.length === 0 || this.isAttachmentReady(n.attachmentIds));
      const setting = this.store.getSetting();
      const settingDirty = setting !== null && setting.dirty;
      if (dirty.length === 0 && !settingDirty) break;
      const limit = Math.max(1, Math.min(MAX_PUSH_LIMIT, meta.pushLimit, DEFAULT_PUSH_LIMIT));
      const batchNotes = dirty.slice(0, settingDirty ? Math.max(0, limit - 1) : limit);
      const includeSetting = settingDirty && (settingDirty && batchNotes.length < limit);
      if (batchNotes.length === 0 && !includeSetting) break;

      const pendingList: PendingMutation[] = batchNotes.map((n) => ensurePending(this.store, n, this.now(), this.newId));
      const mutations: MutationInput[] = pendingList.map(toNoteMutation);
      let pendingSetting: { mutationId: string; baseRev: number; editSeq: number } | null = null;
      if (includeSetting) {
        const s = this.store.getSetting()!;
        pendingSetting = s.pending && s.pending.editSeq === s.localEditSeq && s.pending.baseRev === s.serverRev
          ? s.pending
          : { mutationId: this.newId(), baseRev: s.serverRev, editSeq: s.localEditSeq };
        this.store.putSetting({ ...s, pending: pendingSetting });
        mutations.push({
          mutationId: pendingSetting.mutationId,
          type: 'setting.put',
          noteId: 'settings',
          baseRev: pendingSetting.baseRev,
          editSeq: pendingSetting.editSeq,
          payload: { value: s.value },
        });
      }

      let res: HttpResult<PushResponse | { error: string; message: string }>;
      try {
        res = await this.transport.push(this.deviceId, mutations);
      } catch (err) {
        this.halve('push');
        this.onNotice({ type: 'retry', noteId: null, reason: err instanceof Error ? err.message : '网络异常' });
        needsRetry = true;
        break;
      }
      if (res.status === 401) throw new AuthError();
      if (res.status === 426) throw new ProtocolError();
      if (res.status === 429 || res.status >= 500) {
        this.halve('push');
        const msg = 'message' in res.body ? res.body.message : '服务端暂时不可用';
        this.onNotice({ type: 'retry', noteId: null, reason: msg });
        needsRetry = true;
        break;
      }
      if (res.status !== 200) {
        this.onNotice({ type: 'retry', noteId: null, reason: 'message' in res.body ? res.body.message : `HTTP ${res.status}` });
        needsRetry = true;
        break;
      }
      const body = res.body as PushResponse;
      // 服务端 limits 只作为上限参考；实际批量用本地自适应值（≤ 服务端上限）
      this.rampUp('push', body.limits);

      const byId = new Map<string, PushResult>();
      for (const r of body.results) if (r.mutationId) byId.set(r.mutationId, r);
      let batchRetry = false;
      for (let i = 0; i < mutations.length; i += 1) {
        const m = mutations[i]!;
        const r = byId.get(m.mutationId) ?? body.results[i];
        if (m.type === 'setting.put') {
          if (!r) continue;
          const outcome = applySettingResult(this.applyCtx, r, m.mutationId);
          if (outcome === 'pushed') pushed += 1;
          else if (outcome === 'retry') batchRetry = true;
          continue;
        }
        const pending = pendingList.find((p) => p.mutationId === m.mutationId);
        if (!pending || !r) continue;
        const outcome = applyNoteResult(this.applyCtx, pending, r);
        if (outcome === 'pushed') pushed += 1;
        else if (outcome === 'conflict') {
          pushed += 1;
          conflicts += 1;
        } else if (outcome === 'retry') batchRetry = true;
      }
      if (batchRetry) {
        this.halve('push');
        needsRetry = true;
        break;
      }
    }

    // pull
    let pulled = 0;
    for (let round = 0; round < 200; round += 1) {
      const meta = this.store.getMeta();
      const limit = Math.max(1, Math.min(MAX_PULL_LIMIT, meta.pullLimit));
      let res: HttpResult<PullResponse | { error: string; message: string }>;
      try {
        res = await this.transport.pull(meta.cursor, limit);
      } catch {
        this.halve('pull');
        needsRetry = true;
        break;
      }
      if (res.status === 401) throw new AuthError();
      if (res.status === 426) throw new ProtocolError();
      if (res.status !== 200) {
        if (res.status === 429 || res.status >= 500) this.halve('pull');
        needsRetry = true;
        break;
      }
      const body = res.body as PullResponse;
      // P2 预留：服务端游标下限高于本地已应用游标 → 清空本地并从 0 全量重拉
      if (body.minCursor > meta.cursor && meta.cursor > 0) {
        this.store.resetLocalData?.();
        this.store.putMeta({ ...this.store.getMeta(), cursor: 0 });
        continue;
      }
      for (const change of body.changes) pulled += this.applyChange(change);
      this.rampUp('pull', body.limits);
      const nextMeta: SyncMeta = {
        ...this.store.getMeta(),
        cursor: body.nextCursor,
        lastSyncAt: this.now(),
      };
      this.store.putMeta(nextMeta);
      if (!body.hasMore) break;
    }

    const finalMeta = this.store.getMeta();
    this.store.putMeta({ ...finalMeta, lastSyncAt: this.now() });

    // 维护：每天最多一次，失败不阻塞同步
    await this.maybeMaintenance();

    return {
      pushed,
      pulled,
      conflicts,
      remainingDirty: this.store.listDirtyNotes().length + (this.store.getSetting()?.dirty ? 1 : 0),
      needsRetry,
    };
  }

  private applyChange(change: PullChange): number {
    if (change.entityType === 'note' && change.note) {
      const snap = change.note;
      const local = this.store.getNote(snap.id);
      // 本地有未同步改动：保留本地内容，不推进 serverRev（让服务端按 baseRev 做三方合并）
      if (local && local.dirty) return 0;
      // 已经应用过更新的版本：跳过（游标照常前进）
      if (local && local.serverRev >= snap.rev) return 0;
      this.store.putNote(noteFromSnapshot(snap));
      return 1;
    }
    if (change.entityType === 'setting' && change.setting) {
      const server = change.setting;
      const local = this.store.getSetting();
      if (local && local.dirty) return 0;
      if (local && local.serverRev >= server.rev) return 0;
      const next: LocalSetting = {
        value: server.value,
        serverRev: server.rev,
        dirty: false,
        localEditSeq: local?.localEditSeq ?? 0,
        pending: null,
      };
      this.store.putSetting(next);
      return 1;
    }
    return 0;
  }

  private halve(kind: 'push' | 'pull'): void {
    const meta = this.store.getMeta();
    if (kind === 'push') {
      this.store.putMeta({ ...meta, pushLimit: Math.max(1, Math.floor(meta.pushLimit / 2)), pushStreak: 0 });
    } else {
      this.store.putMeta({ ...meta, pullLimit: Math.max(10, Math.floor(meta.pullLimit / 2)), pullStreak: 0 });
    }
  }

  private rampUp(kind: 'push' | 'pull', serverLimits?: { push: number; pull: number }): void {
    const meta = this.store.getMeta();
    const serverPushCap = Math.min(DEFAULT_PUSH_LIMIT, serverLimits?.push ?? DEFAULT_PUSH_LIMIT);
    const serverPullCap = Math.min(DEFAULT_PULL_LIMIT, serverLimits?.pull ?? DEFAULT_PULL_LIMIT);
    if (kind === 'push') {
      let pushLimit = meta.pushLimit;
      const streak = meta.pushStreak + 1;
      if (streak >= RESTORE_AFTER && pushLimit < serverPushCap) {
        pushLimit += 1;
        this.store.putMeta({ ...meta, pushLimit, pushStreak: 0 });
      } else {
        this.store.putMeta({ ...meta, pushLimit: Math.min(pushLimit, serverPushCap), pushStreak: streak });
      }
    } else {
      let pullLimit = meta.pullLimit;
      const streak = meta.pullStreak + 1;
      if (streak >= RESTORE_AFTER && pullLimit < serverPullCap) {
        pullLimit = Math.min(serverPullCap, pullLimit + 25);
        this.store.putMeta({ ...meta, pullLimit, pullStreak: 0 });
      } else {
        this.store.putMeta({ ...meta, pullLimit: Math.min(pullLimit, MAX_PULL_LIMIT), pullStreak: streak });
      }
    }
  }

  private async maybeMaintenance(): Promise<void> {
    if (!this.transport.maintenance) return;
    const meta = this.store.getMeta();
    const now = this.now();
    if (meta.lastMaintenanceAt !== null && now - meta.lastMaintenanceAt < MAINTENANCE_EVERY_MS) return;
    try {
      const res = await this.transport.maintenance();
      if (res.status === 401) throw new AuthError();
      if (res.status === 200) this.store.putMeta({ ...this.store.getMeta(), lastMaintenanceAt: now });
    } catch (err) {
      if (err instanceof AuthError) throw err;
      // 维护失败不影响同步
    }
  }
}

export function settingToState(s: LocalSetting): SettingState {
  return { value: s.value, rev: s.serverRev };
}

export type { LocalNote, LocalSetting, NoteStore };
