/**
 * notes / settings 侧 push 裁决器（M60-02 / ADR-0036、M101-02）：纯规划层，不做任何 D1 往返。
 * 三种 mutation（setting.put / note.delete / note.put）各自一个纯函数，由 push-plan.ts 的 PLANNERS 表分发；
 * 共享类型、批内上下文与回执 / changes 写语句辅助在 push-plan-base.ts，文档域见 push-plan-docs.ts。
 * 输入是预取好的 mutation_results / notes / note_revisions / attachments / settings，
 * 按请求内顺序模拟状态变化并把写语句追加到 ctx.statements（由外层合并为 1 个 db.batch()）。
 * CAS 由 note_revisions(note_id, rev) 主键与 changes UNIQUE(entity_type, entity_id, rev) 保证：
 * 并发写入触发约束错误 → 整批回滚 → 外层重读重裁（≤ 2 次）。
 */
import { clampCreatedAt, type MutationInput } from '@note/core';
import { adjudicate, type ExistingNote, type LocalNote, type NoteState } from './adjudicate.ts';
import { idsOf, snapshotOf, toExisting, type NoteRow, type NoteSnapshot, type RevisionRow } from './notes.ts';
import { recordResult, settingValue, snapshotOrNull, writeChange, type PlanCtx, type PushResultOut } from './push-plan-base.ts';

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
  target: NoteState & { rev: number };
  localCreatedAt: number;
  conflictOf: string | null;
}

function noteStatements(ctx: PlanCtx, args: ApplyArgs): NoteRow {
  const { db, deviceId, now } = ctx;
  const st = ctx.statements;
  const { existing, noteId, target, localCreatedAt } = args;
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
  writeChange(ctx, 'note', noteId, 'upsert', target.rev);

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

function conflictCopyStatements(ctx: PlanCtx, copy: NoteSnapshot): void {
  const { db, deviceId, now } = ctx;
  const st = ctx.statements;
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
  writeChange(ctx, 'note', copy.id, 'upsert', 1);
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
    recordResult(ctx, m.mutationId, { status: 'conflict', rev: existing.rev });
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
  writeChange(ctx, 'setting', 'settings', 'upsert', newRev);
  recordResult(ctx, m.mutationId, { status: 'applied', rev: newRev });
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
    writeChange(ctx, 'note', m.noteId, 'delete', rev);
    recordResult(ctx, m.mutationId, { status: 'applied', noteId: m.noteId, rev });
    ctx.setNoteState(m.noteId, null);
    return { mutationId: m.mutationId, status: 'applied', note: null };
  }
  recordResult(ctx, m.mutationId, { status: 'applied', noteId: m.noteId, rev: m.baseRev });
  return { mutationId: m.mutationId, status: 'applied', note: null };
}

/** note.put：预取与附件校验后做 CAS / diff3 合并 / 冲突副本裁决并产出写语句 */
export function planNotePut(
  m: Extract<MutationInput, { type: 'note.put' }>,
  ctx: PlanCtx,
): PushResultOut {
  const { deviceId, now, revisions, attachments, newCopyId } = ctx;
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
    const row = noteStatements(ctx, {
      existing: remoteRow,
      noteId,
      target: outcome.target,
      localCreatedAt: payload.createdAt,
      conflictOf: remote?.conflictOf ?? null,
    });
    recordResult(ctx, mutationId, { status: outcome.status, noteId, rev: outcome.target.rev });
    ctx.setNoteState(noteId, row);
    revisions.set(revisionKey(noteId, row.rev), rowToRevision(row));
    return { mutationId, status: outcome.status, note: snapshotOf(row) };
  }

  // conflict / gone
  let noteRow: NoteRow | null = remoteRow;
  if (outcome.target !== null && remoteRow !== null) {
    noteRow = noteStatements(ctx, {
      existing: remoteRow,
      noteId,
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
  conflictCopyStatements(ctx, copy);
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
  recordResult(ctx, mutationId, { status: outcome.status, noteId, rev: noteRow?.rev ?? null, conflictCopyId: copy.id });
  return {
    mutationId,
    status: outcome.status,
    note: noteRow ? snapshotOf(noteRow) : null,
    conflictCopy: copy,
  };
}