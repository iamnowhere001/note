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
 *   - conflict 副本保存已发出的本地版本并干净落地；等待响应期间的新编辑保留在原卡片继续 dirty（ADR-0008）
 */
import {
  MAX_PULL_LIMIT,
  MAX_PUSH_LIMIT,
  DEFAULT_PUSH_LIMIT,
  normalizeClientCreatedAt,
  type MutationInput,
  type NoteSnapshot,
  type PullChange,
  type PullResponse,
  type PushResponse,
  type PushResult,
  type SettingState,
  type SnapshotResponse,
} from '@note/core';
import { applyNoteResult, applySettingResult, type ApplyContext, type SyncNotice } from './apply.ts';
import { halveLimit, rampUpLimit } from './limits.ts';
import {
  ensurePending,
  noteFromSnapshot,
  payloadOf,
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
  /** 协议 v3 快照分页：新设备（cursor=0）或重置后按 id 游标翻页拉取全量快照 */
  snapshot(after: string | null, limit: number): Promise<HttpResult<SnapshotResponse | { error: string; message: string }>>;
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
  /** 本次同步是否触发过本地数据重置（minCursor 推进后的全量重拉） */
  reset: boolean;
}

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
    input: Partial<Pick<LocalNote, 'content' | 'pinned' | 'attachmentIds' | 'createdAt' | 'unlockAt'>> = {},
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
      unlockAt: input.unlockAt ?? null,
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
    patch: Partial<Pick<LocalNote, 'content' | 'pinned' | 'deletedAt' | 'attachmentIds' | 'unlockAt'>>,
  ): LocalNote {
    const note = this.store.getNote(id);
    if (!note) throw new Error(`卡片不存在：${id}`);
    const now = this.now();
    const changed =
      (patch.content !== undefined && patch.content !== note.content) ||
      (patch.pinned !== undefined && patch.pinned !== note.pinned) ||
      (patch.deletedAt !== undefined && patch.deletedAt !== note.deletedAt) ||
      (patch.attachmentIds !== undefined &&
        JSON.stringify(patch.attachmentIds) !== JSON.stringify(note.attachmentIds)) ||
      (patch.unlockAt !== undefined && (patch.unlockAt ?? null) !== (note.unlockAt ?? null));
    if (!changed) return note;
    const contentChanged = patch.content !== undefined && patch.content !== note.content;
    if (contentChanged) this.store.recordHistory?.(id, note.content, now);
    const next: LocalNote = {
      ...note,
      ...(patch.content !== undefined ? { content: patch.content } : {}),
      ...(patch.pinned !== undefined ? { pinned: patch.pinned } : {}),
      ...(patch.deletedAt !== undefined ? { deletedAt: patch.deletedAt } : {}),
      ...(patch.attachmentIds !== undefined ? { attachmentIds: [...patch.attachmentIds] } : {}),
      ...(patch.unlockAt !== undefined ? { unlockAt: patch.unlockAt } : {}),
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

  /**
   * 回收站彻底删除（ADR-0029）：立刻从本地移除。
   * - 从未上传过的卡片：只删本地，不需要网络；
   * - 已同步过的卡片：登记一条 note.delete 待发，由 push 让服务端物理删除并通知其他设备。
   */
  purgeNote(id: string): void {
    const note = this.store.getNote(id);
    if (!note) return;
    this.blocked.delete(id);
    if (note.neverSynced || note.serverRev === 0) {
      this.store.deleteNote(id);
      this.store.deletePending(id);
      return;
    }
    this.store.deleteNote(id);
    const pending: PendingMutation = {
      mutationId: this.newId(),
      noteId: id,
      baseRev: note.serverRev,
      editSeq: note.localEditSeq,
      kind: 'delete',
      payload: payloadOf(note),
      createdAt: this.now(),
    };
    this.store.putPending(pending);
  }

  /** 一次完整同步：先 push 所有 dirty（每批 ≤ pushLimit，直到清空或需要重试），再 pull 到最新，最后按需维护。 */
  async syncOnce(): Promise<SyncSummary> {
    let pushed = 0;
    let conflicts = 0;
    let needsRetry = false;
    let reset = false;

    // push：最多 50 轮防止意外死循环
    for (let round = 0; round < 50; round += 1) {
      const meta = this.store.getMeta();
      const deletePendings = this.store.listPending().filter((p) => p.kind === 'delete' && !this.blocked.has(p.noteId));
      const dirty = this.store
        .listDirtyNotes()
        .filter((n) => !this.blocked.has(n.id))
        .filter((n) => n.attachmentIds.length === 0 || this.isAttachmentReady(n.attachmentIds));
      const setting = this.store.getSetting();
      const settingDirty = setting !== null && setting.dirty;
      if (deletePendings.length === 0 && dirty.length === 0 && !settingDirty) break;
      const limit = Math.max(1, Math.min(MAX_PUSH_LIMIT, meta.pushLimit, DEFAULT_PUSH_LIMIT));
      const takeDeletes = deletePendings.slice(0, limit);
      const remainingSlots = Math.max(0, limit - takeDeletes.length - (settingDirty ? 1 : 0));
      const batchNotes = dirty.slice(0, remainingSlots);
      const includeSetting = settingDirty && takeDeletes.length + batchNotes.length < limit;
      if (takeDeletes.length === 0 && batchNotes.length === 0 && !includeSetting) break;

      const pendingList: PendingMutation[] = [
        ...takeDeletes,
        ...batchNotes.map((n) => ensurePending(this.store, n, this.now(), this.newId)),
      ];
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
        halveLimit(this.store, 'push');
        this.onNotice({ type: 'retry', noteId: null, reason: err instanceof Error ? err.message : '网络异常' });
        needsRetry = true;
        break;
      }
      if (res.status === 401) throw new AuthError();
      if (res.status === 426) throw new ProtocolError();
      if (res.status === 429 || res.status >= 500) {
        halveLimit(this.store, 'push');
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
      rampUpLimit(this.store, 'push', body.limits);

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
        halveLimit(this.store, 'push');
        needsRetry = true;
        break;
      }
    }

    // pull：cursor=0（新设备 / 本地库重建）先走快照；随后增量拉取
    let pulled = 0;
    let needSnapshot = this.store.getMeta().cursor === 0;
    for (let round = 0; round < 400; round += 1) {
      if (needSnapshot) {
        const snapOutcome = await this.runSnapshot();
        if (snapOutcome === 'retry') {
          needsRetry = true;
          break;
        }
        pulled += snapOutcome.pulled;
        needSnapshot = false;
        continue;
      }
      const meta = this.store.getMeta();
      const limit = Math.max(1, Math.min(MAX_PULL_LIMIT, meta.pullLimit));
      let res: HttpResult<PullResponse | { error: string; message: string }>;
      try {
        res = await this.transport.pull(meta.cursor, limit);
      } catch {
        halveLimit(this.store, 'pull');
        needsRetry = true;
        break;
      }
      if (res.status === 401) throw new AuthError();
      if (res.status === 426) throw new ProtocolError();
      if (res.status !== 200) {
        if (res.status === 429 || res.status >= 500) halveLimit(this.store, 'pull');
        needsRetry = true;
        break;
      }
      const body = res.body as PullResponse;
      // 服务端已裁掉游标之前的历史 / 明确要求重置 → 清空本地，改走快照重建
      if (body.reset === true || (body.minCursor > meta.cursor && meta.cursor > 0)) {
        this.store.resetLocalData?.();
        this.store.putMeta({ ...this.store.getMeta(), cursor: 0 });
        reset = true;
        needSnapshot = true;
        continue;
      }
      for (const change of body.changes) pulled += this.applyChange(change);
      rampUpLimit(this.store, 'pull', body.limits);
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

    return {
      pushed,
      pulled,
      conflicts,
      remainingDirty:
        this.store.listDirtyNotes().length +
        this.store.listPending().filter((p) => p.kind === 'delete').length +
        (this.store.getSetting()?.dirty ? 1 : 0),
      needsRetry,
      reset,
    };
  }

  /** 快照重建：按 id 游标翻页应用全量快照；完成后游标设为服务端 snapshotCursor，后续继续增量拉取 */
  private async runSnapshot(): Promise<{ pulled: number } | 'retry'> {
    let after: string | null = null;
    let pulled = 0;
    let cursorSet = false;
    for (let round = 0; round < 500; round += 1) {
      let res: HttpResult<SnapshotResponse | { error: string; message: string }>;
      try {
        res = await this.transport.snapshot(after, MAX_PULL_LIMIT);
      } catch {
        halveLimit(this.store, 'pull');
        return 'retry';
      }
      if (res.status === 401) throw new AuthError();
      if (res.status === 426) throw new ProtocolError();
      if (res.status !== 200) {
        if (res.status === 429 || res.status >= 500) halveLimit(this.store, 'pull');
        return 'retry';
      }
      const body = res.body as SnapshotResponse;
      for (const snap of body.notes) pulled += this.applyNoteSnapshot(snap);
      if (body.setting) pulled += this.applySettingSnapshot(body.setting);
      if (!cursorSet) {
        this.store.putMeta({ ...this.store.getMeta(), cursor: body.snapshotCursor, lastSyncAt: this.now() });
        cursorSet = true;
      }
      if (!body.hasMore || !body.nextAfter) break;
      after = body.nextAfter;
    }
    return { pulled };
  }

  private applyNoteSnapshot(snap: NoteSnapshot): number {
    const local = this.store.getNote(snap.id);
    // 本地待发的彻底删除尚未送达：不因旧快照把卡片复活
    if (this.store.getPending(snap.id)?.kind === 'delete') return 0;
    // 本地有未同步改动：保留本地内容，不推进 serverRev（让服务端按 baseRev 做三方合并）
    if (local && local.dirty) return 0;
    if (local && local.serverRev >= snap.rev) return 0;
    this.store.putNote(noteFromSnapshot(snap));
    return 1;
  }

  private applySettingSnapshot(server: SettingState): number {
    const local = this.store.getSetting();
    if (local && local.dirty) return 0;
    if (local && local.serverRev >= server.rev) return 0;
    this.store.putSetting({
      value: server.value,
      serverRev: server.rev,
      dirty: false,
      localEditSeq: local?.localEditSeq ?? 0,
      pending: null,
    });
    return 1;
  }

  private applyChange(change: PullChange): number {
    if (change.entityType === 'note' && change.op === 'delete' && !change.note) return this.applyNoteDeleted(change.entityId);
    if (change.entityType === 'note' && change.note) return this.applyNoteSnapshot(change.note);
    if (change.entityType === 'setting' && change.setting) return this.applySettingSnapshot(change.setting);
    return 0;
  }

  /** 其他设备彻底删除（op=delete）：本地干净副本直接删；本地有未同步改动则保留，推送时按 gone 生成冲突副本 */
  private applyNoteDeleted(id: string): number {
    const local = this.store.getNote(id);
    const pending = this.store.getPending(id);
    if (!local) {
      if (pending?.kind === 'delete') {
        this.store.deletePending(id);
        return 1;
      }
      return 0;
    }
    if (local.dirty) return 0;
    this.store.deleteNote(id);
    if (pending?.kind === 'delete') this.store.deletePending(id);
    return 1;
  }
}

export function settingToState(s: LocalSetting): SettingState {
  return { value: s.value, rev: s.serverRev };
}

export type { LocalNote, LocalSetting, NoteStore };
