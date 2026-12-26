/**
 * push 裁决共享基座（M101-02）：notes 侧（push-plan-ops.ts）与 docs 侧（push-plan-docs.ts）共用的
 * 类型、批内上下文、幂等回执与写语句辅助；不含任何实体的裁决逻辑。
 * 依赖方向：push-plan.ts（组合根）→ push-plan-{ops,docs}.ts（对等 planner）→ push-plan-base.ts。
 */
import type { DocSnapshot, KbSnapshot, MutationInput } from '@note/core';
import type { DocRow, KbRow } from './docs-rows.ts';
import { idsOf, snapshotOf, type NoteRow, type NoteSnapshot, type RevisionRow, type SettingRow } from './notes.ts';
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

/** 单个 planner 可用的批内状态：语句缓冲 + 已模拟的 notes / settings / 知识库 / 文档状态 */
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

/** 写一条幂等回执：同一 mutationId 的重试由 planBatch 命中此处后直接返回 duplicate */
export function recordResult(ctx: PlanCtx, mutationId: string, summary: Record<string, unknown>): void {
  ctx.statements.push(
    ctx.db
      .prepare('INSERT INTO mutation_results (mutation_id, response_json, created_at) VALUES (?, ?, ?)')
      .bind(mutationId, JSON.stringify(summary), ctx.now),
  );
}

/** 追加式变更索引（changes 永不裁剪，供 pull 增量下发） */
export function writeChange(ctx: PlanCtx, entityType: 'note' | 'setting' | 'kb' | 'doc', id: string, op: 'upsert' | 'delete', rev: number): void {
  ctx.statements.push(
    ctx.db
      .prepare('INSERT INTO changes (entity_type, entity_id, op, rev, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(entityType, id, op, rev, ctx.now),
  );
}

export function settingValue(row: SettingRow | null): { value: Record<string, unknown>; rev: number } | null {
  if (!row) return null;
  return { value: JSON.parse(row.value_json) as Record<string, unknown>, rev: row.rev };
}

export function snapshotOrNull(row: NoteRow | null): NoteSnapshot | null {
  return row ? snapshotOf(row) : null;
}

export function kbSnapshotOrNull(row: KbRow | null): KbSnapshot | null {
  return row ? { id: row.id, title: row.title, description: row.description, icon: row.icon, sortOrder: row.sort_order, pinned: row.pinned === 1, createdAt: row.created_at, updatedAt: row.updated_at, deletedAt: row.deleted_at, rev: row.rev } : null;
}

export function docSnapshotOrNull(row: DocRow | null): DocSnapshot | null {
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