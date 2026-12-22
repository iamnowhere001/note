/**
 * push 批量裁决（协议 v3 / ADR-0023）：纯规划层，不做任何 D1 往返。
 * 输入是预取好的 mutation_results / notes / note_revisions / attachments / settings，
 * 按请求内顺序模拟状态变化并产出 1 个 db.batch() 所需的全部语句与逐条结果。
 * CAS 由 note_revisions(note_id, rev) 主键与 changes UNIQUE(entity_type, entity_id, rev) 保证：
 * 并发写入触发约束错误 → 整批回滚 → 外层重读重裁（≤ 2 次）。
 */
import { clampCreatedAt, type MutationInput } from '@note/core';
import { adjudicate, type ExistingNote, type LocalNote, type NoteState } from './adjudicate.ts';
import {
  idsOf,
  snapshotOf,
  toExisting,
  type NoteRow,
  type NoteSnapshot,
  type RevisionRow,
  type SettingRow,
} from './notes.ts';
import type { D1Database, D1PreparedStatement } from './types.ts';

export interface PushResultOut {
  mutationId?: string;
  status: 'applied' | 'merged' | 'conflict' | 'duplicate' | 'gone' | 'invalid' | 'retry';
  note?: NoteSnapshot | null;
  conflictCopy?: NoteSnapshot;
  setting?: { value: Record<string, unknown>; rev: number } | null;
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
}

export interface PlanContext extends Prefetched {
  db: D1Database;
  deviceId: string;
  now: number;
  /** 冲突副本 ID 生成器（生产用 uuidv7；测试可注入确定性序列） */
  newCopyId: (now: number) => string;
}

export interface PlanOutcome {
  results: PushResultOut[];
  statements: D1PreparedStatement[];
}

function settingValue(row: SettingRow | null): { value: Record<string, unknown>; rev: number } | null {
  if (!row) return null;
  return { value: JSON.parse(row.value_json) as Record<string, unknown>, rev: row.rev };
}

function summaryJson(r: { status: string; noteId?: string; rev?: number | null; conflictCopyId?: string | null }): string {
  return JSON.stringify(r);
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

export function planBatch(mutations: MutationInput[], ctx: PlanContext): PlanOutcome {
  const { db, deviceId, now, revisions, attachments, newCopyId } = ctx;
  const st: D1PreparedStatement[] = [];
  const results: PushResultOut[] = [];
  const noteStates = new Map<string, NoteRow | null>();
  let settingState: SettingRow | null = ctx.setting;
  const processed = new Map<string, PushResultOut>();

  const getNoteState = (id: string): NoteRow | null => {
    if (noteStates.has(id)) return noteStates.get(id) ?? null;
    return ctx.notes.get(id) ?? null;
  };
  const getSettingState = (): SettingRow | null => settingState;
  const recordResult = (mutationId: string, r: PushResultOut): void => {
    processed.set(mutationId, r);
    results.push(r);
  };

  for (const m of mutations) {
    // 1) 幂等：本请求内已处理过，或服务端已有回执
    const inBatch = processed.get(m.mutationId);
    if (inBatch) {
      const dup: PushResultOut =
        m.type === 'setting.put'
          ? { mutationId: m.mutationId, status: 'duplicate', setting: settingValue(getSettingState()) }
          : { mutationId: m.mutationId, status: 'duplicate', note: snapshotOrNull(getNoteState(m.noteId)) };
      void inBatch;
      results.push(dup);
      continue;
    }
    if (ctx.mutationResults.has(m.mutationId)) {
      const dup: PushResultOut =
        m.type === 'setting.put'
          ? { mutationId: m.mutationId, status: 'duplicate', setting: settingValue(getSettingState()) }
          : { mutationId: m.mutationId, status: 'duplicate', note: snapshotOrNull(getNoteState(m.noteId)) };
      recordResult(m.mutationId, dup);
      continue;
    }

    if (m.type === 'setting.put') {
      const existing = getSettingState();
      const current = settingValue(existing);
      if (existing && existing.rev !== m.baseRev) {
        st.push(
          db
            .prepare('INSERT OR REPLACE INTO mutation_results (mutation_id, response_json, created_at) VALUES (?, ?, ?)')
            .bind(m.mutationId, summaryJson({ status: 'conflict', rev: existing.rev }), now),
        );
        recordResult(m.mutationId, { mutationId: m.mutationId, status: 'conflict', setting: current });
        continue;
      }
      if (!existing && m.baseRev !== 0) {
        recordResult(m.mutationId, { mutationId: m.mutationId, status: 'conflict', setting: null });
        continue;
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
      settingState = { id: 1, value_json: valueJson, rev: newRev, updated_at: now };
      recordResult(m.mutationId, { mutationId: m.mutationId, status: 'applied', setting: { value: m.payload.value, rev: newRev } });
      continue;
    }

    if (m.type === 'note.delete') {
      const existing = getNoteState(m.noteId);
      // 远端在其他设备被恢复且已有新版本：不删，回传远端状态（客户端以远端为准放回时间线）
      if (existing && existing.rev !== m.baseRev && existing.deleted_at === null) {
        recordResult(m.mutationId, { mutationId: m.mutationId, status: 'conflict', note: snapshotOf(existing) });
        continue;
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
        noteStates.set(m.noteId, null);
        recordResult(m.mutationId, { mutationId: m.mutationId, status: 'applied', note: null });
      } else {
        st.push(
          db
            .prepare('INSERT INTO mutation_results (mutation_id, response_json, created_at) VALUES (?, ?, ?)')
            .bind(m.mutationId, summaryJson({ status: 'applied', noteId: m.noteId, rev: m.baseRev }), now),
        );
        recordResult(m.mutationId, { mutationId: m.mutationId, status: 'applied', note: null });
      }
      continue;
    }

    // note.put
    const { mutationId, noteId, baseRev, payload } = m;
    const missing = payload.attachmentIds.filter((id) => !attachments.has(id));
    if (missing.length > 0) {
      results.push({ mutationId, status: 'invalid', reason: `附件尚未上传：${missing.join(', ')}` });
      continue;
    }
    const remoteRow = getNoteState(noteId);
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
      recordResult(mutationId, { mutationId, status: 'duplicate', note: snapshotOrNull(remoteRow) });
      continue;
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
      noteStates.set(noteId, row);
      revisions.set(revisionKey(noteId, row.rev), rowToRevision(row));
      recordResult(mutationId, { mutationId, status: outcome.status, note: snapshotOf(row) });
      continue;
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
      noteStates.set(noteId, noteRow);
    }
    const copy: NoteSnapshot = {
      ...outcome.copy,
      updatedAt: now,
      attachmentIds: [...outcome.copy.attachmentIds],
      unlockAt: outcome.copy.unlockAt ?? null,
    };
    conflictCopyStatements(st, db, copy, deviceId, now);
    revisions.set(revisionKey(copy.id, 1), copyToRevision(copy, deviceId, now));
    noteStates.set(copy.id, {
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
    recordResult(mutationId, {
      mutationId,
      status: outcome.status,
      note: noteRow ? snapshotOf(noteRow) : null,
      conflictCopy: copy,
    });
  }

  return { results, statements: st };
}

function snapshotOrNull(row: NoteRow | null): NoteSnapshot | null {
  return row ? snapshotOf(row) : null;
}