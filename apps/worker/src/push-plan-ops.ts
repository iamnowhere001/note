/**
 * push 批量裁决的「实体处理器」（M60-02 / ADR-0036）：纯规划层，不做任何 D1 往返。
 * 三种 mutation（setting.put / note.delete / note.put）各自一个纯函数，由 PLANNERS 表单点分发；
 * 输入是预取好的 mutation_results / notes / note_revisions / attachments / settings，
 * 按请求内顺序模拟状态变化并把写语句追加到 ctx.statements（由外层合并为 1 个 db.batch()）。
 * CAS 由 note_revisions(note_id, rev) 主键与 changes UNIQUE(entity_type, entity_id, rev) 保证：
 * 并发写入触发约束错误 → 整批回滚 → 外层重读重裁（≤ 2 次）。
 */
import { clampCreatedAt, type DocSnapshot, type KbSnapshot, type MutationInput } from '@note/core';
import { adjudicate, type ExistingNote, type LocalNote, type NoteState } from './adjudicate.ts';
import type { DocRow, KbRow } from './docs-rows.ts';
import {
  idsOf,
  snapshotOf,
  toExisting,
  type NoteRow,
  type NoteSnapshot,
  type RevisionRow,
  type SettingRow,
} from './notes.ts';
import { planDocDelete, planDocPut, planKbDelete, planKbPut } from './push-plan-docs.ts';
import type { D1Database, D1PreparedStatement } from './types.ts';

export interface PushResultOut {
  mutationId?: string;
  status: 'applied' | 'merged' | 'conflict' | 'duplicate' | 'gone' | 'missing' | 'invalid' | 'retry';
  note?: NoteSnapshot | null;
  kb?: KbSnapshot | null;
  doc?: DocSnapshot | null;
  conflictCopy?: NoteSnapshot | DocSnapshot;
  setting?: { value: Record<string, unknown>; rev: number } | null;
  /** status=missing 时列出服务端缺少的附件 id（ADR-0037） */
  missing?: string[];
  reason?: string;
}

export interface Prefetched {
  /** mutationId → 已保存的回执摘要 JSON */
  mutationResults: Map<string, string>;
  notes: Map<string, NoteRow>;
  /** `${noteId}:${rev}` → 旧 revision */
  revisions: Map<string, RevisionRow>;
  attachments: Set<string>;
  setting: SettingRow | null;
  kbs: Map<string, KbRow>;
  docs: Map<string, DocRow>;
  /** kbId → 库内 docs 行 id 集合（含软删；kb.delete 栅栏判定） */
  kbDocs: Map<string, Set<string>>;
}

export interface PlanContext extends Prefetched {
  db: D1Database;
  deviceId: string;
  now: number;
  /** 冲突副本 ID 生成器（生产用 uuidv7；测试可注入确定性序列） */
  newCopyId: (now: number) => string;
}

/** 单个 planner 可用的批内状态：语句缓冲 + 已模拟的 notes / settings 状态 */
export interface PlanCtx extends PlanContext {
  statements: D1PreparedStatement[];
  getNoteState(id: string): NoteRow | null;
  setNoteState(id: string, row: NoteRow | null): void;
  getSettingState(): SettingRow | null;
  setSettingState(row: SettingRow | null): void;
  getKbState(id: string): KbRow | null;
  setKbState(id: string, row: KbRow | null): void;
  getDocState(id: string): DocRow | null;
  setDocState(id: string, row: DocRow | null): void;
  getKbDocs(kbId: string): Set<string>;
}

export interface PlanOutcome {
  results: PushResultOut[];
  statements: D1PreparedStatement[];
}

export function settingValue(row: SettingRow | null): { value: Record<string, unknown>; rev: number } | null {
  if (!row) return null;
  return { value: JSON.parse(row.value_json) as Record<string, unknown>, rev: row.rev };
}

export function snapshotOrNull(row: NoteRow | null): NoteSnapshot | null {
  return row ? snapshotOf(row) : null;
}

function kbSnapshotOrNull(row: KbRow | null): KbSnapshot | null {
  return row ? { id: row.id, title: row.title, description: row.description, icon: row.icon, sortOrder: row.sort_order, pinned: row.pinned === 1, createdAt: row.created_at, updatedAt: row.updated_at, deletedAt: row.deleted_at, rev: row.rev } : null;
}

function docSnapshotOrNull(row: DocRow | null): DocSnapshot | null {
  if (!row) return null;
  return { id: row.id, kbId: row.kb_id, parentId: row.parent_id, title: row.title, content: row.content, icon: row.icon, sortOrder: row.sort_order, pinned: row.pinned === 1, createdAt: row.created_at, clientCreatedAt: row.client_created_at, updatedAt: row.updated_at, deletedAt: row.deleted_at, conflictOf: row.conflict_of, attachmentIds: idsOf(row.attachments_json), rev: row.rev };
}

/** 幂等命中时的回执：setting 回当前设置，其余回当前实体快照（已不存在则为 null） */
export function duplicateResult(
  m: MutationInput,
  ctx: Pick<PlanCtx, 'getNoteState' | 'getSettingState' | 'getKbState' | 'getDocState'>,
): PushResultOut {
  if (m.type === 'setting.put') {
    return { mutationId: m.mutationId, status: 'duplicate', setting: settingValue(ctx.getSettingState()) };
  }
  if (m.type === 'kb.put' || m.type === 'kb.delete') {
    return { mutationId: m.mutationId, status: 'duplicate', kb: kbSnapshotOrNull(ctx.getKbState(m.kbId)) };
  }
  if (m.type === 'doc.put' || m.type === 'doc.delete') {
    return { mutationId: m.mutationId, status: 'duplicate', doc: docSnapshotOrNull(ctx.getDocState(m.docId)) };
  }
  return { mutationId: m.mutationId, status: 'duplicate', note: snapshotOrNull(ctx.getNoteState(m.noteId)) };
}

function summaryJson(r: { status: string; noteId?: string; rev?: number | null; conflictCopyId?: string | null }): string {
  return JSON.stringify(r);
}

function revisionKey(noteId: string, rev: number): string {
  return `${noteId}:${rev}`;
}

function rowToRevision(row: NoteRow): RevisionRow {
  return {
    note_id: row.id,
    rev: row.rev,
    content: row.content,
    pinned: row.pinned,
    deleted_at: row.deleted_at,
    attachments_json: row.attachments_json,
    updated_at: row.updated_at,
    device_id: row.last_device_id,
    unlock_at: row.unlock_at,
  };
}

function copyToRevision(copy: NoteSnapshot, deviceId: string, now: number): RevisionRow {
  return {
    note_id: copy.id,
    rev: 1,
    content: copy.content,
    pinned: 0,
    deleted_at: null,
    attachments_json: JSON.stringify(copy.attachmentIds),
    updated_at: now,
    device_id: deviceId,
    unlock_at: copy.unlockAt ?? null,
  };
}

interface ApplyArgs {
  existing: NoteRow | null;
  noteId: string;
  deviceId: string;
  now: number;
  target: NoteState & { rev: number };
  localCreatedAt: number;
  conflictOf: string | null;
}

function noteStatements(st: D1PreparedStatement[], db: D1Database, args: ApplyArgs): NoteRow {
  const { existing, noteId, deviceId, now, target, localCreatedAt } = args;
  const attJson = JSON.stringify(target.attachmentIds);
  const pinnedInt = target.pinned ? 1 : 0;
  const unlockAt = target.unlockAt ?? null;
  const row: NoteRow = existing
    ? {
        ...existing,
        content: target.content,
        updated_at: now,
        pinned: pinnedInt,
        deleted_at: target.deletedAt,
        attachments_json: attJson,
        rev: target.rev,
        last_device_id: deviceId,
        unlock_at: unlockAt,
      }
    : {
        id: noteId,
        content: target.content,
        created_at: clampCreatedAt(localCreatedAt, now),
        client_created_at: localCreatedAt,
        updated_at: now,
        pinned: pinnedInt,
        deleted_at: target.deletedAt,
        conflict_of: args.conflictOf,
        attachments_json: attJson,
        rev: target.rev,
        last_device_id: deviceId,
        unlock_at: unlockAt,
      };

  // 1) CAS：插入期望 rev 的快照；主键冲突会抛错回滚整批
  st.push(
    db
      .prepare(
        `INSERT INTO note_revisions (note_id, rev, content, pinned, deleted_at, attachments_json, updated_at, device_id, unlock_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(noteId, target.rev, target.content, pinnedInt, target.deletedAt, attJson, now, deviceId, unlockAt),
  );

  // 2) notes 主表
  if (existing) {
    st.push(
      db
        .prepare(
          `UPDATE notes SET content = ?, updated_at = ?, pinned = ?, deleted_at = ?, attachments_json = ?, rev = ?, last_device_id = ?, unlock_at = ?
           WHERE id = ? AND rev = ?`,
        )
        .bind(target.content, now, pinnedInt, target.deletedAt, attJson, target.rev, deviceId, unlockAt, noteId, existing.rev),
    );
  } else {
    st.push(
      db
        .prepare(
          `INSERT INTO notes (id, content, created_at, client_created_at, updated_at, pinned, deleted_at, conflict_of, attachments_json, rev, last_device_id, unlock_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          noteId,
          target.content,
          row.created_at,
          localCreatedAt,
          now,
          pinnedInt,
          target.deletedAt,
          args.conflictOf,
          attJson,
          target.rev,
          deviceId,
          unlockAt,
        ),
    );
  }

  // 3) 追加式变更索引（不再存 payload，快照由 pull JOIN 主表获取）
  st.push(
    db
      .prepare(`INSERT INTO changes (entity_type, entity_id, op, rev, created_at) VALUES ('note', ?, 'upsert', ?, ?)`)
      .bind(noteId, target.rev, now),
  );

  // 4) 附件引用关系（以服务端 attachments 表为准）
  const oldIds = existing ? idsOf(existing.attachments_json) : [];
  for (const id of oldIds) {
    if (!target.attachmentIds.includes(id)) {
      st.push(
        db.prepare('UPDATE attachments SET note_id = NULL, detached_at = ? WHERE id = ? AND note_id = ?').bind(now, id, noteId),
      );
    }
  }
  for (const id of target.attachmentIds) {
    if (!oldIds.includes(id)) {
      st.push(db.prepare('UPDATE attachments SET note_id = ?, detached_at = NULL WHERE id = ?').bind(noteId, id));
    }
  }
  return row;
}

function conflictCopyStatements(st: D1PreparedStatement[], db: D1Database, copy: NoteSnapshot, deviceId: string, now: number): void {
  const attJson = JSON.stringify(copy.attachmentIds);
  const unlockAt = copy.unlockAt ?? null;
  st.push(
    db
      .prepare(
        `INSERT INTO note_revisions (note_id, rev, content, pinned, deleted_at, attachments_json, updated_at, device_id, unlock_at)
         VALUES (?, 1, ?, 0, NULL, ?, ?, ?, ?)`,
      )
      .bind(copy.id, copy.content, attJson, now, deviceId, unlockAt),
  );
  st.push(
    db
      .prepare(
        `INSERT INTO notes (id, content, created_at, client_created_at, updated_at, pinned, deleted_at, conflict_of, attachments_json, rev, last_device_id, unlock_at)
         VALUES (?, ?, ?, ?, ?, 0, NULL, ?, ?, 1, ?, ?)`,
      )
      .bind(copy.id, copy.content, copy.createdAt, copy.clientCreatedAt, now, copy.conflictOf, attJson, deviceId, unlockAt),
  );
  st.push(
    db
      .prepare(`INSERT INTO changes (entity_type, entity_id, op, rev, created_at) VALUES ('note', ?, 'upsert', 1, ?)`)
      .bind(copy.id, now),
  );
  for (const id of copy.attachmentIds) {
    st.push(db.prepare('UPDATE attachments SET note_id = ?, detached_at = NULL WHERE id = ?').bind(copy.id, id));
  }
}

/** setting.put：设置无合并语义，rev 不匹配即 conflict，以服务端当前值为准 */
export function planSettingPut(
  m: Extract<MutationInput, { type: 'setting.put' }>,
  ctx: PlanCtx,
): PushResultOut {
  const { db, now } = ctx;
  const st = ctx.statements;
  const existing = ctx.getSettingState();
  if (existing && existing.rev !== m.baseRev) {
    st.push(
      db
        .prepare('INSERT OR REPLACE INTO mutation_results (mutation_id, response_json, created_at) VALUES (?, ?, ?)')
        .bind(m.mutationId, summaryJson({ status: 'conflict', rev: existing.rev }), now),
    );
    return { mutationId: m.mutationId, status: 'conflict', setting: settingValue(existing) };
  }
  if (!existing && m.baseRev !== 0) {
    return { mutationId: m.mutationId, status: 'conflict', setting: null };
  }
  const valueJson = JSON.stringify(m.payload.value);
  const newRev = m.baseRev + 1;
  if (existing) {
    st.push(
      db.prepare('UPDATE settings SET value_json = ?, rev = ?, updated_at = ? WHERE id = 1 AND rev = ?').bind(valueJson, newRev, now, m.baseRev),
    );
  } else {
    st.push(db.prepare('INSERT INTO settings (id, value_json, rev, updated_at) VALUES (1, ?, 1, ?)').bind(valueJson, now));
  }
  st.push(
    db
      .prepare(`INSERT INTO changes (entity_type, entity_id, op, rev, created_at) VALUES ('setting', 'settings', 'upsert', ?, ?)`)
      .bind(newRev, now),
  );
  st.push(
    db
      .prepare('INSERT INTO mutation_results (mutation_id, response_json, created_at) VALUES (?, ?, ?)')
      .bind(m.mutationId, summaryJson({ status: 'applied', rev: newRev }), now),
  );
  ctx.setSettingState({ id: 1, value_json: valueJson, rev: newRev, updated_at: now });
  return { mutationId: m.mutationId, status: 'applied', setting: { value: m.payload.value, rev: newRev } };
}

/** note.delete：物理清理回收站卡片并下发 op=delete；远端已恢复且更新则 conflict 回传远端快照 */
export function planNoteDelete(
  m: Extract<MutationInput, { type: 'note.delete' }>,
  ctx: PlanCtx,
): PushResultOut {
  const { db, now } = ctx;
  const st = ctx.statements;
  const existing = ctx.getNoteState(m.noteId);
  if (existing && existing.rev !== m.baseRev && existing.deleted_at === null) {
    return { mutationId: m.mutationId, status: 'conflict', note: snapshotOf(existing) };
  }
  if (existing) {
    const rev = existing.rev + 1;
    st.push(db.prepare('DELETE FROM note_revisions WHERE note_id = ?').bind(m.noteId));
    for (const id of idsOf(existing.attachments_json)) {
      st.push(
        db
          .prepare('UPDATE attachments SET note_id = NULL, detached_at = COALESCE(detached_at, ?) WHERE id = ? AND note_id = ?')
          .bind(now, id, m.noteId),
      );
    }
    st.push(db.prepare('DELETE FROM notes WHERE id = ?').bind(m.noteId));
    st.push(
      db
        .prepare(`INSERT INTO changes (entity_type, entity_id, op, rev, created_at) VALUES ('note', ?, 'delete', ?, ?)`)
        .bind(m.noteId, rev, now),
    );
    st.push(
      db
        .prepare('INSERT INTO mutation_results (mutation_id, response_json, created_at) VALUES (?, ?, ?)')
        .bind(m.mutationId, summaryJson({ status: 'applied', noteId: m.noteId, rev }), now),
    );
    ctx.setNoteState(m.noteId, null);
    return { mutationId: m.mutationId, status: 'applied', note: null };
  }
  st.push(
    db
      .prepare('INSERT INTO mutation_results (mutation_id, response_json, created_at) VALUES (?, ?, ?)')
      .bind(m.mutationId, summaryJson({ status: 'applied', noteId: m.noteId, rev: m.baseRev }), now),
  );
  return { mutationId: m.mutationId, status: 'applied', note: null };
}

/** note.put：预取与附件校验后做 CAS / diff3 合并 / 冲突副本裁决并产出写语句 */
export function planNotePut(
  m: Extract<MutationInput, { type: 'note.put' }>,
  ctx: PlanCtx,
): PushResultOut {
  const { db, deviceId, now, revisions, attachments, newCopyId } = ctx;
  const st = ctx.statements;
  const { mutationId, noteId, baseRev, payload } = m;
  const missing = payload.attachmentIds.filter((id) => !attachments.has(id));
  if (missing.length > 0) {
    // 附件尚未上传（ADR-0037）：可重试的暂态，不写 mutation_results；客户端补齐后用同一 mutationId 重推
    return { mutationId, status: 'missing', missing };
  }
  const remoteRow = ctx.getNoteState(noteId);
  const remote: ExistingNote | null = remoteRow ? toExisting(remoteRow) : null;
  const baseRow = baseRev > 0 ? revisions.get(revisionKey(noteId, baseRev)) ?? null : null;
  const base =
    baseRow !== undefined && baseRow !== null
      ? {
          content: baseRow.content,
          pinned: baseRow.pinned === 1,
          deletedAt: baseRow.deleted_at,
          attachmentIds: idsOf(baseRow.attachments_json),
          unlockAt: baseRow.unlock_at ?? null,
          rev: baseRow.rev,
        }
      : null;
  const local: LocalNote = {
    content: payload.content,
    createdAt: payload.createdAt,
    pinned: payload.pinned,
    deletedAt: payload.deletedAt,
    attachmentIds: payload.attachmentIds,
    unlockAt: payload.unlockAt ?? null,
  };
  const copyId = newCopyId(now);
  const outcome = adjudicate({ remote, base, baseRev, local, now, copyId, originalId: noteId });

  if (outcome.kind === 'duplicate') {
    return { mutationId, status: 'duplicate', note: snapshotOrNull(remoteRow) };
  }

  if (outcome.kind === 'apply') {
    const row = noteStatements(st, db, {
      existing: remoteRow,
      noteId,
      deviceId,
      now,
      target: outcome.target,
      localCreatedAt: payload.createdAt,
      conflictOf: remote?.conflictOf ?? null,
    });
    st.push(
      db
        .prepare('INSERT INTO mutation_results (mutation_id, response_json, created_at) VALUES (?, ?, ?)')
        .bind(mutationId, summaryJson({ status: outcome.status, noteId, rev: outcome.target.rev }), now),
    );
    ctx.setNoteState(noteId, row);
    revisions.set(revisionKey(noteId, row.rev), rowToRevision(row));
    return { mutationId, status: outcome.status, note: snapshotOf(row) };
  }

  // conflict / gone
  let noteRow: NoteRow | null = remoteRow;
  if (outcome.target !== null && remoteRow !== null) {
    noteRow = noteStatements(st, db, {
      existing: remoteRow,
      noteId,
      deviceId,
      now,
      target: outcome.target,
      localCreatedAt: payload.createdAt,
      conflictOf: remote?.conflictOf ?? null,
    });
    revisions.set(revisionKey(noteId, noteRow.rev), rowToRevision(noteRow));
    ctx.setNoteState(noteId, noteRow);
  }
  const copy: NoteSnapshot = {
    ...outcome.copy,
    updatedAt: now,
    attachmentIds: [...outcome.copy.attachmentIds],
    unlockAt: outcome.copy.unlockAt ?? null,
  };
  conflictCopyStatements(st, db, copy, deviceId, now);
  revisions.set(revisionKey(copy.id, 1), copyToRevision(copy, deviceId, now));
  ctx.setNoteState(copy.id, {
    id: copy.id,
    content: copy.content,
    created_at: copy.createdAt,
    client_created_at: copy.clientCreatedAt,
    updated_at: now,
    pinned: 0,
    deleted_at: null,
    conflict_of: copy.conflictOf,
    attachments_json: JSON.stringify(copy.attachmentIds),
    rev: 1,
    last_device_id: deviceId,
    unlock_at: copy.unlockAt ?? null,
  });
  st.push(
    db
      .prepare('INSERT INTO mutation_results (mutation_id, response_json, created_at) VALUES (?, ?, ?)')
      .bind(
        mutationId,
        summaryJson({ status: outcome.status, noteId, rev: noteRow?.rev ?? null, conflictCopyId: copy.id }),
        now,
      ),
  );
  return {
    mutationId,
    status: outcome.status,
    note: noteRow ? snapshotOf(noteRow) : null,
    conflictCopy: copy,
  };
}

type Planners = {
  [K in MutationInput['type']]: (m: Extract<MutationInput, { type: K }>, ctx: PlanCtx) => PushResultOut;
};

const PLANNERS: Planners = {
  'setting.put': planSettingPut,
  'note.delete': planNoteDelete,
  'note.put': planNotePut,
  'kb.put': planKbPut,
  'kb.delete': planKbDelete,
  'doc.put': planDocPut,
  'doc.delete': planDocDelete,
};

/** 单点分发：按 mutation.type 选 planner（表内签名按类型精确收窄，调用处还原为联合入参） */
export function planMutation(m: MutationInput, ctx: PlanCtx): PushResultOut {
  const planner = PLANNERS[m.type] as (mutation: MutationInput, context: PlanCtx) => PushResultOut;
  return planner(m, ctx);
}