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
  SYNC_ENTITY_TYPES,
  type MutationInput, type NoteSnapshot, type PullChange, type PullResponse, type PushResponse,
  type PushResult, type SettingState, type SnapshotResponse, type SyncResponse,
} from '@note/core';
import { type ApplyContext, type SyncNotice } from './apply.ts';
import { DOCS_SNAPSHOT_CURSOR, DOCS_SNAPSHOT_DONE, type DocsStore } from './docs-store.ts';
import { applyDocsChange, runDocsSnapshot, type DocsSyncContext, type SnapshotRequestOptions } from './docs-sync.ts';
import { halveLimit, rampUpLimit } from './limits.ts';
import { hasOutgoing, pendingCount, selectOutbox, type OutboxItem } from './outbox.ts';
import { reconcileDocs, reconcileNotes, resetDocsSnapshotProgress } from './reconcile.ts';
import { noteFromSnapshot, payloadOf, type LocalNote, type LocalSetting, type NoteStore, type PendingMutation } from './store.ts';

export { AuthError, ProtocolError, isTimeoutError } from './errors.ts';
import { AuthError, isTimeoutError, ProtocolError } from './errors.ts';
export interface HttpResult<T> {
  status: number;
  body: T;
}

export interface SyncTransport {
  /** 协议 v3 单往返（ADR-0035）：提交一批出站（可为空）+ 拉取 after 之后的一页变更 */
  sync(
    deviceId: string,
    mutations: MutationInput[],
    after: number,
    limit: number,
    entities?: readonly import('@note/core').SyncEntityType[],
  ): Promise<HttpResult<SyncResponse | { error: string; message: string }>>;
  /** 协议 v3 快照分页：新设备（cursor=0）或重置后按 id 游标翻页拉取全量快照；文档快照带 entities/kbAfter/docsAfter */
  snapshot(
    after: string | null,
    limit: number,
    opts?: SnapshotRequestOptions,
  ): Promise<HttpResult<SnapshotResponse | { error: string; message: string }>>;
}

const MAX_SYNC_ROUNDS = 400;
/** 待同步合计达到该值视为大积压：单批上限临时放大到 pushLimit * 2（不超协议硬上限） */
export const BACKLOG_BOOST_MIN = 100;

export type { SyncNotice } from './apply.ts';
/** 同步未完全收敛的原因类别（ADR-0047）；网络异常 / 请求超时 / 非 200 / retry 回执 / 附件未补齐 / 快照失败 */
export type SyncInterruption = 'network' | 'timeout' | 'server' | 'retry' | 'missing' | 'snapshot';

export interface SyncProgress {
  /** 本次 syncOnce 已成功推送的卡片数；remaining 为当前仍未送达的本地改动条数（与 remainingDirty 同口径） */
  pushed: number;
  remaining: number;
  /** 当前阶段（ADR-0066）：snapshot=正在取回云端快照；push / pull=增量往返；pulled=本次已从云端取回并应用的条数 */
  phase?: 'push' | 'pull' | 'snapshot';
  pulled?: number;
}

export interface EngineOptions {
  store: NoteStore;
  /** 文档域存储（M66-02）：提供时同步 kb/doc 并用全部实体声明能力；缺省行为与旧客户端一致 */
  docsStore?: DocsStore;
  transport: SyncTransport;
  deviceId: string;
  now?: () => number;
  newId: () => string;
  onNotice?: (notice: SyncNotice) => void;
  /** 附件缺失回执（ADR-0037）时补齐这些附件；未注入 / false / 抛错则暂停出站并标记 needsRetry */
  onMissingAttachments?: (attachmentIds: string[]) => Promise<boolean> | boolean;
  /** 每轮结束与收尾时的进度回调（ADR-0047）：已推卡片数与剩余待同步条数 */
  onProgress?: (progress: SyncProgress) => void;
}

export interface SyncSummary {
  pushed: number;
  pulled: number;
  conflicts: number;
  remainingDirty: number;
  needsRetry: boolean;
  /** 本次同步是否触发过本地数据重置（minCursor 推进后的全量重拉） */
  reset: boolean;
  /** needsRetry 为 true 时的中断类别；完全收敛为 null */
  interrupted: SyncInterruption | null;
}

export { pendingCount } from './outbox.ts';
export class SyncEngine {
  readonly store: NoteStore;
  private readonly docsStore?: DocsStore;
  private readonly transport: SyncTransport;
  private readonly deviceId: string;
  private readonly now: () => number;
  private readonly newId: () => string;
  private readonly onNotice: (notice: SyncNotice) => void;
  private readonly onMissingAttachments?: (attachmentIds: string[]) => Promise<boolean> | boolean;
  private readonly onProgress?: (progress: SyncProgress) => void;
  /** 本次运行中校验失败（invalid）的卡片，跳过直到内容再次变化 */
  private readonly blocked = new Set<string>();
  /** 服务端要求重置后待完成对账（ADR-0066）：快照全部成功前不清理本地，失败保留标记下次重试 */
  private resetPending = false;
  private readonly applyCtx: ApplyContext;

  constructor(opts: EngineOptions) {
    this.store = opts.store;
    this.docsStore = opts.docsStore;
    this.transport = opts.transport;
    this.deviceId = opts.deviceId;
    this.now = opts.now ?? (() => Date.now());
    this.newId = opts.newId;
    this.onNotice = opts.onNotice ?? (() => {});
    this.onMissingAttachments = opts.onMissingAttachments;
    this.onProgress = opts.onProgress;
    this.applyCtx = {
      store: this.store,
      ...(opts.docsStore ? { docsStore: opts.docsStore } : {}),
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

  /**
   * 一次完整同步（ADR-0035 单循环）：cursor=0 先走快照；随后每轮把一批出站（≤ pushLimit）连同当前游标
   * 交给一次 `POST /api/v1/sync`，先应用 push 回执再应用拉取页；仍有待发或 hasMore 时继续，直到收敛或退避。
   */
  async syncOnce(): Promise<SyncSummary> {
    let pushed = 0;
    let conflicts = 0;
    let needsRetry = false;
    let interrupted: SyncInterruption | null = null;
    let reset = false;
    let needSnapshot = this.store.getMeta().cursor === 0;
    let needDocsSnapshot = !needSnapshot && !!this.docsStore && this.docsStore.getLocalMeta(DOCS_SNAPSHOT_DONE) !== '1';
    let pulled = 0;
    /** 本轮 push 回执要求整批 retry：暂停后续出站，但仍把已经返回的 pull 页与后续页拉完 */
    let pushPaused = false;
    /** 本次 syncOnce 内 missing→补传→重推的次数（上限 2，防止异常 hook 空转） */
    let missingRetries = 0;
    /** 大积压按本次 syncOnce 开头判定（ADR-0047）：一旦开启整次同步保持放大，避免剩到 99 条就跳回 20 */
    const backlogBoost = pendingCount(this.store, this.docsStore) >= BACKLOG_BOOST_MIN;

    for (let round = 0; round < MAX_SYNC_ROUNDS; round += 1) {
      if (needSnapshot) {
        const snapOutcome = await this.runSnapshot((n) => this.emitProgress(pushed, 'snapshot', pulled + n));
        if (snapOutcome === 'retry') {
          needsRetry = true;
          interrupted ??= 'snapshot';
          break;
        }
        pulled += snapOutcome.pulled;
        needSnapshot = false;
        this.emitProgress(pushed);
        continue;
      }
      if (needDocsSnapshot && this.docsStore) {
        const docsOutcome = await runDocsSnapshot(this.docsCtx(), this.transport, (n) => this.emitProgress(pushed, 'snapshot', pulled + n));
        if (docsOutcome === 'retry') {
          halveLimit(this.store, 'pull');
          needsRetry = true;
          interrupted ??= 'snapshot';
          break;
        }
        pulled += docsOutcome.pulled;
        needDocsSnapshot = false;
        this.emitProgress(pushed);
        continue;
      }
      const batch = pushPaused ? null : this.collectBatch(backlogBoost);
      const mutations = batch ? batch.map((item) => item.mutation) : [];
      const meta = this.store.getMeta();
      const pullLimit = Math.max(1, Math.min(MAX_PULL_LIMIT, meta.pullLimit));
      const before = { pushed, pulled, cursor: meta.cursor };
      let res: HttpResult<SyncResponse | { error: string; message: string }>;
      try {
        res = this.docsStore
          ? await this.transport.sync(this.deviceId, mutations, meta.cursor, pullLimit, SYNC_ENTITY_TYPES)
          : await this.transport.sync(this.deviceId, mutations, meta.cursor, pullLimit);
      } catch (err) {
        this.backoff(mutations.length > 0, err instanceof Error ? err.message : '网络异常');
        needsRetry = true;
        interrupted ??= isTimeoutError(err) ? 'timeout' : 'network';
        break;
      }
      if (res.status === 401) throw new AuthError();
      if (res.status === 426) throw new ProtocolError();
      if (res.status !== 200) {
        this.backoff(mutations.length > 0, 'message' in res.body ? res.body.message : `HTTP ${res.status}`);
        needsRetry = true;
        interrupted ??= 'server';
        break;
      }
      const body = res.body as SyncResponse;
      // 服务端 limits 只作为上限参考；实际批量用本地自适应值（≤ 服务端上限）
      if (batch) rampUpLimit(this.store, 'push', body.limits);

      let handledResult = false;
      if (batch) {
        const applied = this.applyPushResults(batch, body);
        pushed += applied.pushed;
        conflicts += applied.conflicts;
        handledResult = applied.handled;
        if (applied.retry) {
          halveLimit(this.store, 'push');
          needsRetry = true;
          interrupted ??= 'retry';
          pushPaused = true;
        }
        if (applied.missing.length > 0) {
          // 附件缺失（ADR-0037）：请注入的钩子补齐，下一轮沿用同一 mutationId 重推
          missingRetries += 1;
          const ready = missingRetries <= 2 ? await this.ensureAttachments(applied.missing) : false;
          if (!ready) {
            needsRetry = true;
            interrupted ??= 'missing';
            pushPaused = true;
          }
        }
      }

      const page = this.applyPullPage(body);
      pulled += page.pulled;
      this.emitProgress(pushed, pushed > 0 ? 'push' : 'pull', pulled);
      if (page.reset) {
        reset = true;
        needSnapshot = true;
        continue;
      }
      if (body.hasMore) continue;
      // 无更多页：没有待发即结束；有回执 retry 也结束；否则若本轮毫无进展（异常的缺回执响应）防止空转
      if (pushPaused || !this.hasOutgoing()) break;
      const progressed =
        handledResult ||
        pushed !== before.pushed ||
        pulled !== before.pulled ||
        this.store.getMeta().cursor !== before.cursor;
      if (!progressed) break;
    }

    const finalMeta = this.store.getMeta();
    // ADR-0047：「最近同步」只表示最近一次完全收敛的同步；中断/失败保留上一次成功时间
    if (!needsRetry) this.store.putMeta({ ...finalMeta, lastSyncAt: this.now() });
    this.emitProgress(pushed);

    return {
      pushed,
      pulled,
      conflicts,
      remainingDirty: pendingCount(this.store, this.docsStore),
      needsRetry,
      reset,
      interrupted: needsRetry ? (interrupted ?? 'retry') : null,
    };
  }

  private emitProgress(pushed: number, phase?: SyncProgress['phase'], pulled?: number): void {
    if (!this.onProgress) return;
    const next: SyncProgress = { pushed, remaining: pendingCount(this.store, this.docsStore) };
    if (phase) next.phase = phase;
    if (pulled !== undefined) next.pulled = pulled;
    this.onProgress(next);
  }

  /** 出站筛选口径：invalid 屏蔽（selectOutbox 与 hasOutgoing 共用） */
  private outboxState() {
    return { store: this.store, ...(this.docsStore ? { docsStore: this.docsStore } : {}), blocked: this.blocked };
  }

  private docsCtx(): DocsSyncContext {
    return {
      store: this.store,
      docs: this.docsStore!,
      now: this.now,
      newId: this.newId,
      notify: this.onNotice,
      block: (id) => this.blocked.add(id),
      unblock: (id) => this.blocked.delete(id),
    };
  }

  /** 调用注入的附件补齐钩子；未注入 / 返回 false / 抛错都视为未补齐 */
  private async ensureAttachments(ids: string[]): Promise<boolean> {
    if (!this.onMissingAttachments) return false;
    try {
      return (await this.onMissingAttachments(ids)) === true;
    } catch {
      return false;
    }
  }

  /** 收集下一批出站：delete 待发 → dirty 卡片 → setting，合计不超过本地 pushLimit（大积压时临时放大） */
  private collectBatch(backlogBoost: boolean): OutboxItem[] | null {
    const meta = this.store.getMeta();
    const base = Math.max(1, Math.min(MAX_PUSH_LIMIT, meta.pushLimit, DEFAULT_PUSH_LIMIT));
    const limit = backlogBoost ? Math.max(base, Math.min(MAX_PUSH_LIMIT, meta.pushLimit * 2)) : base;
    const items = selectOutbox(this.outboxState(), this.now(), this.newId, limit);
    return items.length > 0 ? items : null;
  }

  /** 是否还有未送达的本地改动（与 collectBatch 同一组筛选口径） */
  private hasOutgoing(): boolean {
    return hasOutgoing(this.outboxState());
  }

  /** 应用一批 push 回执；按 mutationId 对齐，缺失回执的条目保持原待发状态 */
  private applyPushResults(
    batch: OutboxItem[],
    body: Pick<PushResponse, 'results'>,
  ): { pushed: number; conflicts: number; retry: boolean; handled: boolean; missing: string[] } {
    const byId = new Map<string, PushResult>();
    for (const r of body.results) if (r.mutationId) byId.set(r.mutationId, r);
    let pushed = 0;
    let conflicts = 0;
    let retry = false;
    let handled = false;
    const missing = new Set<string>();
    for (let i = 0; i < batch.length; i += 1) {
      const item = batch[i]!;
      const r = byId.get(item.mutation.mutationId) ?? body.results[i];
      if (!r) continue;
      handled = true;
      const outcome = item.apply(this.applyCtx, r);
      if (outcome === 'pushed') pushed += 1;
      else if (outcome === 'conflict') {
        pushed += 1;
        conflicts += 1;
      } else if (outcome === 'retry') retry = true;
      else if (outcome === 'missing') for (const id of r.missing ?? []) missing.add(id);
    }
    return { pushed, conflicts, retry, handled, missing: [...missing] };
  }

  /** 应用一页拉取；游标落后于服务端保留下限时回到快照（不清本地数据，见 ADR-0066） */
  private applyPullPage(body: PullResponse): { pulled: number; reset: boolean } {
    const meta = this.store.getMeta();
    if (body.reset === true || (body.minCursor > meta.cursor && meta.cursor > 0)) {
      // 只归零游标并重跑文档快照进度；本地 dirty / 待发保留，快照完整落地后再对账清理
      this.resetPending = true;
      if (this.docsStore) resetDocsSnapshotProgress(this.docsStore);
      this.store.putMeta({ ...meta, cursor: 0 });
      return { pulled: 0, reset: true };
    }
    let pulled = 0;
    for (const change of body.changes) pulled += this.applyChange(change);
    rampUpLimit(this.store, 'pull', body.limits);
    // lastSyncAt 不在这里写（ADR-0047）：只有 syncOnce 完全收敛才算一次成功同步
    this.store.putMeta({ ...this.store.getMeta(), cursor: body.nextCursor });
    return { pulled, reset: false };
  }

  /** 失败退避：pull 限额总减半；有出站时同时减半 push 限额并提示 retry */
  private backoff(hadPush: boolean, reason: string): void {
    halveLimit(this.store, 'pull');
    if (hadPush) {
      halveLimit(this.store, 'push');
      this.onNotice({ type: 'retry', noteId: null, reason });
    }
  }

  /** 快照重建：按 id 游标翻页应用全量快照；完整成功后才对账并推进游标（ADR-0066），失败本地不动 */
  private async runSnapshot(onPage?: (pulled: number) => void): Promise<{ pulled: number } | 'retry'> {
    let after: string | null = null;
    let pulled = 0;
    let docsCursor: number | null = null;
    if (this.docsStore) {
      if (this.docsStore.getLocalMeta(DOCS_SNAPSHOT_DONE) !== '1') {
        const r = await runDocsSnapshot(this.docsCtx(), this.transport, (n) => onPage?.(pulled + n));
        if (r === 'retry') {
          halveLimit(this.store, 'pull');
          return 'retry';
        }
        pulled += r.pulled;
        if (this.resetPending) reconcileDocs(this.docsCtx(), r);
      }
      const saved = this.docsStore.getLocalMeta(DOCS_SNAPSHOT_CURSOR);
      if (saved !== null && saved !== '') {
        const n = Number(saved);
        if (Number.isFinite(n)) docsCursor = n;
      }
    }
    const seenNotes = new Set<string>();
    let snapshotCursor = 0;
    let complete = false;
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
      for (const snap of body.notes) {
        seenNotes.add(snap.id);
        pulled += this.applyNoteSnapshot(snap);
      }
      if (body.setting) pulled += this.applySettingSnapshot(body.setting);
      snapshotCursor = body.snapshotCursor;
      onPage?.(pulled);
      if (!body.hasMore || !body.nextAfter) {
        complete = true;
        break;
      }
      after = body.nextAfter;
    }
    if (!complete) {
      halveLimit(this.store, 'pull');
      return 'retry';
    }
    if (this.resetPending) {
      reconcileNotes(this.store, seenNotes);
      this.resetPending = false;
    }
    this.store.putMeta({
      ...this.store.getMeta(),
      cursor: docsCursor !== null ? Math.min(snapshotCursor, docsCursor) : snapshotCursor,
    });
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
    if ((change.entityType === 'doc' || change.entityType === 'kb') && this.docsStore) {
      return applyDocsChange(this.docsCtx(), change);
    }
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

