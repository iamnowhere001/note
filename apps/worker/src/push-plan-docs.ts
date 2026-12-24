/**
 * 文档域 push 裁决器（M66-02 / ADR-0050）：纯规划层，不做任何 D1 往返。
 * kb.put / kb.delete / doc.put / doc.delete：CAS 由 changes UNIQUE(entity_type, entity_id, rev) 与主键约束兜底；
 * 服务端无历史与 diff3：文档冲突保留远端 + 按本地已发 payload 生成冲突副本（标题后缀「（冲突副本）」，附件共享同一 id）。
 */
import { clampCreatedAt, type DocPutPayload, type MutationInput } from '@note/core';
import { conflictDocTitle, docSnapshotOf, kbSnapshotOf, sameDoc, sameKb, type DocRow, type KbRow } from './docs-rows.ts';
import { idsOf } from './notes.ts';
import type { PlanCtx, PushResultOut } from './push-plan-ops.ts';

function recordResult(ctx: PlanCtx, mutationId: string, summary: Record<string, unknown>): void {
  ctx.statements.push(
    ctx.db
      .prepare('INSERT INTO mutation_results (mutation_id, response_json, created_at) VALUES (?, ?, ?)')
      .bind(mutationId, JSON.stringify(summary), ctx.now),
  );
}

function writeChange(ctx: PlanCtx, entityType: 'kb' | 'doc', id: string, op: 'upsert' | 'delete', rev: number): void {
  ctx.statements.push(
    ctx.db
      .prepare('INSERT INTO changes (entity_type, entity_id, op, rev, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(entityType, id, op, rev, ctx.now),
  );
}

function bindDocAttachments(ctx: PlanCtx, docId: string, oldIds: string[], newIds: string[]): void {
  for (const id of oldIds) {
    if (!newIds.includes(id)) {
      ctx.statements.push(
        ctx.db.prepare('UPDATE attachments SET doc_id = NULL, detached_at = ? WHERE id = ? AND doc_id = ?').bind(ctx.now, id, docId),
      );
    }
  }
  for (const id of newIds) {
    if (!oldIds.includes(id)) {
      ctx.statements.push(ctx.db.prepare('UPDATE attachments SET doc_id = ?, detached_at = NULL WHERE id = ?').bind(docId, id));
    }
  }
}

function docRowFromPayload(payload: DocPutPayload, id: string, rev: number, conflictOf: string | null, deviceId: string, now: number): DocRow {
  return {
    id,
    kb_id: payload.kbId,
    parent_id: payload.parentId,
    title: payload.title,
    content: payload.content,
    icon: payload.icon,
    attachments_json: JSON.stringify(payload.attachmentIds),
    sort_order: payload.sortOrder,
    pinned: payload.pinned ? 1 : 0,
    created_at: clampCreatedAt(payload.createdAt, now),
    client_created_at: payload.createdAt,
    updated_at: now,
    deleted_at: payload.deletedAt,
    conflict_of: conflictOf,
    rev,
    last_device_id: deviceId,
  };
}

function conflictCopyRow(payload: DocPutPayload, originalId: string, copyId: string, deviceId: string, now: number): DocRow {
  return {
    id: copyId,
    kb_id: payload.kbId,
    parent_id: payload.parentId,
    title: conflictDocTitle(payload.title),
    content: payload.content,
    icon: payload.icon,
    attachments_json: JSON.stringify(payload.attachmentIds),
    sort_order: payload.sortOrder,
    pinned: 0,
    created_at: clampCreatedAt(payload.createdAt, now),
    client_created_at: payload.createdAt,
    updated_at: now,
    deleted_at: null,
    conflict_of: originalId,
    rev: 1,
    last_device_id: deviceId,
  };
}

function writeDocCreate(ctx: PlanCtx, row: DocRow): void {
  ctx.statements.push(
    ctx.db
      .prepare(
        `INSERT INTO docs (id, kb_id, parent_id, title, content, icon, attachments_json, sort_order, pinned, created_at, client_created_at, updated_at, deleted_at, conflict_of, rev, last_device_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        row.id,
        row.kb_id,
        row.parent_id,
        row.title,
        row.content,
        row.icon,
        row.attachments_json,
        row.sort_order,
        row.pinned,
        row.created_at,
        row.client_created_at,
        row.updated_at,
        row.deleted_at,
        row.conflict_of,
        row.rev,
        row.last_device_id,
      ),
  );
  writeChange(ctx, 'doc', row.id, 'upsert', row.rev);
  // 冲突副本与原文共享附件 id；doc_id 记账归属到当前写入的文档，GC 以 notes/docs 引用并集为准
  for (const id of idsOf(row.attachments_json)) {
    ctx.statements.push(ctx.db.prepare('UPDATE attachments SET doc_id = ?, detached_at = NULL WHERE id = ?').bind(row.id, id));
  }
}

function writeDocUpdate(ctx: PlanCtx, existing: DocRow, row: DocRow): void {
  ctx.statements.push(
    ctx.db
      .prepare(
        `UPDATE docs SET kb_id = ?, parent_id = ?, title = ?, content = ?, icon = ?, attachments_json = ?, sort_order = ?, pinned = ?, deleted_at = ?, conflict_of = ?, updated_at = ?, rev = ?, last_device_id = ?
         WHERE id = ? AND rev = ?`,
      )
      .bind(
        row.kb_id,
        row.parent_id,
        row.title,
        row.content,
        row.icon,
        row.attachments_json,
        row.sort_order,
        row.pinned,
        row.deleted_at,
        row.conflict_of,
        row.updated_at,
        row.rev,
        row.last_device_id,
        existing.id,
        existing.rev,
      ),
  );
  writeChange(ctx, 'doc', row.id, 'upsert', row.rev);
  bindDocAttachments(ctx, row.id, idsOf(existing.attachments_json), idsOf(row.attachments_json));
}

function applyDocUpdate(existing: DocRow, payload: DocPutPayload, ctx: PlanCtx, mutationId: string): PushResultOut {
  const row: DocRow = {
    ...existing,
    kb_id: payload.kbId,
    parent_id: payload.parentId,
    title: payload.title,
    content: payload.content,
    icon: payload.icon,
    attachments_json: JSON.stringify(payload.attachmentIds),
    sort_order: payload.sortOrder,
    pinned: payload.pinned ? 1 : 0,
    deleted_at: payload.deletedAt,
    conflict_of: existing.conflict_of ?? payload.conflictOf ?? null,
    updated_at: ctx.now,
    rev: existing.rev + 1,
    last_device_id: ctx.deviceId,
  };
  writeDocUpdate(ctx, existing, row);
  recordResult(ctx, mutationId, { status: 'applied', docId: row.id, rev: row.rev });
  ctx.setDocState(row.id, row);
  return { mutationId, status: 'applied', doc: docSnapshotOf(row) };
}

function conflictDoc(remote: DocRow, payload: DocPutPayload, ctx: PlanCtx, mutationId: string): PushResultOut {
  const copy = conflictCopyRow(payload, remote.id, ctx.newCopyId(ctx.now), ctx.deviceId, ctx.now);
  writeDocCreate(ctx, copy);
  ctx.setDocState(copy.id, copy);
  recordResult(ctx, mutationId, { status: 'conflict', docId: remote.id, rev: remote.rev, conflictCopyId: copy.id });
  return { mutationId, status: 'conflict', doc: docSnapshotOf(remote), conflictCopy: docSnapshotOf(copy) };
}

/** doc.put：附件校验 → CAS / 幂等吸收 / 软删胜出 / gone / 冲突副本 */
export function planDocPut(m: Extract<MutationInput, { type: 'doc.put' }>, ctx: PlanCtx): PushResultOut {
  const { mutationId, docId, baseRev, payload: p } = m;
  const missing = p.attachmentIds.filter((id) => !ctx.attachments.has(id));
  if (missing.length > 0) return { mutationId, status: 'missing', missing };
  const remote = ctx.getDocState(docId);

  if (baseRev === 0) {
    if (!remote) {
      const row = docRowFromPayload(p, docId, 1, p.conflictOf ?? null, ctx.deviceId, ctx.now);
      writeDocCreate(ctx, row);
      recordResult(ctx, mutationId, { status: 'applied', docId, rev: 1 });
      ctx.setDocState(docId, row);
      return { mutationId, status: 'applied', doc: docSnapshotOf(row) };
    }
    if (sameDoc(remote, p)) {
      recordResult(ctx, mutationId, { status: 'duplicate', docId, rev: remote.rev });
      return { mutationId, status: 'duplicate', doc: docSnapshotOf(remote) };
    }
    return conflictDoc(remote, p, ctx, mutationId);
  }

  if (!remote) {
    if (p.deletedAt !== null) {
      recordResult(ctx, mutationId, { status: 'gone', docId });
      return { mutationId, status: 'gone', doc: null };
    }
    const copy = conflictCopyRow(p, docId, ctx.newCopyId(ctx.now), ctx.deviceId, ctx.now);
    writeDocCreate(ctx, copy);
    ctx.setDocState(copy.id, copy);
    recordResult(ctx, mutationId, { status: 'gone', docId, conflictCopyId: copy.id });
    return { mutationId, status: 'gone', doc: null, conflictCopy: docSnapshotOf(copy) };
  }

  if (remote.rev === baseRev) return applyDocUpdate(remote, p, ctx, mutationId);

  if (sameDoc(remote, p)) {
    recordResult(ctx, mutationId, { status: 'duplicate', docId, rev: remote.rev });
    return { mutationId, status: 'duplicate', doc: docSnapshotOf(remote) };
  }

  if (p.deletedAt !== null) {
    if (remote.deleted_at !== null) {
      recordResult(ctx, mutationId, { status: 'duplicate', docId, rev: remote.rev });
      return { mutationId, status: 'duplicate', doc: docSnapshotOf(remote) };
    }
    // 删除意图胜出：保留远端最新正文，只写墓碑（回收站 30 天可恢复）
    const rev = remote.rev + 1;
    const row: DocRow = { ...remote, deleted_at: p.deletedAt, updated_at: ctx.now, rev, last_device_id: ctx.deviceId };
    ctx.statements.push(
      ctx.db
        .prepare('UPDATE docs SET deleted_at = ?, updated_at = ?, rev = ?, last_device_id = ? WHERE id = ? AND rev = ?')
        .bind(p.deletedAt, ctx.now, rev, ctx.deviceId, remote.id, remote.rev),
    );
    writeChange(ctx, 'doc', remote.id, 'upsert', rev);
    recordResult(ctx, mutationId, { status: 'merged', docId, rev });
    ctx.setDocState(docId, row);
    return { mutationId, status: 'merged', doc: docSnapshotOf(row) };
  }

  return conflictDoc(remote, p, ctx, mutationId);
}

/** doc.delete：物理删除 + 解除附件归属 + op=delete；远端仍在使用且 rev 不匹配 → conflict */
export function planDocDelete(m: Extract<MutationInput, { type: 'doc.delete' }>, ctx: PlanCtx): PushResultOut {
  const { mutationId, docId, baseRev } = m;
  const existing = ctx.getDocState(docId);
  if (!existing) {
    recordResult(ctx, mutationId, { status: 'applied', docId, rev: baseRev });
    return { mutationId, status: 'applied', doc: null };
  }
  if (existing.rev !== baseRev && existing.deleted_at === null) {
    return { mutationId, status: 'conflict', doc: docSnapshotOf(existing) };
  }
  const rev = existing.rev + 1;
  ctx.statements.push(ctx.db.prepare('DELETE FROM docs WHERE id = ?').bind(docId));
  for (const id of idsOf(existing.attachments_json)) {
    ctx.statements.push(
      ctx.db
        .prepare('UPDATE attachments SET doc_id = NULL, detached_at = COALESCE(detached_at, ?) WHERE id = ? AND doc_id = ?')
        .bind(ctx.now, id, docId),
    );
  }
  writeChange(ctx, 'doc', docId, 'delete', rev);
  recordResult(ctx, mutationId, { status: 'applied', docId, rev });
  ctx.setDocState(docId, null);
  return { mutationId, status: 'applied', doc: null };
}

function writeKbUpdate(ctx: PlanCtx, existing: KbRow, row: KbRow): void {
  ctx.statements.push(
    ctx.db
      .prepare(
        `UPDATE knowledge_bases SET title = ?, description = ?, icon = ?, sort_order = ?, pinned = ?, deleted_at = ?, updated_at = ?, rev = ?, last_device_id = ?
         WHERE id = ? AND rev = ?`,
      )
      .bind(
        row.title,
        row.description,
        row.icon,
        row.sort_order,
        row.pinned,
        row.deleted_at,
        row.updated_at,
        row.rev,
        row.last_device_id,
        existing.id,
        existing.rev,
      ),
  );
  writeChange(ctx, 'kb', row.id, 'upsert', row.rev);
}

/** kb.put：同 CAS；冲突不回写本地元数据，也不建副本 */
export function planKbPut(m: Extract<MutationInput, { type: 'kb.put' }>, ctx: PlanCtx): PushResultOut {
  const { mutationId, kbId, baseRev, payload: p } = m;
  const existing = ctx.getKbState(kbId);
  if (!existing) {
    const rev = baseRev + 1;
    const row: KbRow = {
      id: kbId,
      title: p.title,
      description: p.description,
      icon: p.icon,
      sort_order: p.sortOrder,
      pinned: p.pinned ? 1 : 0,
      created_at: clampCreatedAt(p.createdAt, ctx.now),
      updated_at: ctx.now,
      deleted_at: p.deletedAt,
      rev,
      last_device_id: ctx.deviceId,
    };
    ctx.statements.push(
      ctx.db
        .prepare(
          `INSERT INTO knowledge_bases (id, title, description, icon, sort_order, pinned, created_at, updated_at, deleted_at, rev, last_device_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(row.id, row.title, row.description, row.icon, row.sort_order, row.pinned, row.created_at, row.updated_at, row.deleted_at, row.rev, row.last_device_id),
    );
    writeChange(ctx, 'kb', kbId, 'upsert', rev);
    recordResult(ctx, mutationId, { status: 'applied', kbId, rev });
    ctx.setKbState(kbId, row);
    return { mutationId, status: 'applied', kb: kbSnapshotOf(row) };
  }
  if (baseRev === 0 && sameKb(existing, p)) {
    recordResult(ctx, mutationId, { status: 'duplicate', kbId, rev: existing.rev });
    return { mutationId, status: 'duplicate', kb: kbSnapshotOf(existing) };
  }
  if (baseRev > 0 && existing.rev === baseRev) {
    const row: KbRow = {
      ...existing,
      title: p.title,
      description: p.description,
      icon: p.icon,
      sort_order: p.sortOrder,
      pinned: p.pinned ? 1 : 0,
      deleted_at: p.deletedAt,
      updated_at: ctx.now,
      rev: baseRev + 1,
      last_device_id: ctx.deviceId,
    };
    writeKbUpdate(ctx, existing, row);
    recordResult(ctx, mutationId, { status: 'applied', kbId, rev: row.rev });
    ctx.setKbState(kbId, row);
    return { mutationId, status: 'applied', kb: kbSnapshotOf(row) };
  }
  if (baseRev > 0 && sameKb(existing, p)) {
    recordResult(ctx, mutationId, { status: 'duplicate', kbId, rev: existing.rev });
    return { mutationId, status: 'duplicate', kb: kbSnapshotOf(existing) };
  }
  recordResult(ctx, mutationId, { status: 'conflict', kbId, rev: existing.rev });
  return { mutationId, status: 'conflict', kb: kbSnapshotOf(existing) };
}

/** kb.delete：库内仍有 docs 行（含软删）或 rev 不匹配（远端元数据变过）→ conflict；否则物理删 + op=delete */
export function planKbDelete(m: Extract<MutationInput, { type: 'kb.delete' }>, ctx: PlanCtx): PushResultOut {
  const { mutationId, kbId, baseRev } = m;
  const existing = ctx.getKbState(kbId);
  if (!existing) {
    recordResult(ctx, mutationId, { status: 'applied', kbId, rev: baseRev });
    return { mutationId, status: 'applied', kb: null };
  }
  if (ctx.getKbDocs(kbId).size > 0 || existing.rev !== baseRev) {
    return { mutationId, status: 'conflict', kb: kbSnapshotOf(existing) };
  }
  const rev = existing.rev + 1;
  ctx.statements.push(ctx.db.prepare('DELETE FROM knowledge_bases WHERE id = ?').bind(kbId));
  writeChange(ctx, 'kb', kbId, 'delete', rev);
  recordResult(ctx, mutationId, { status: 'applied', kbId, rev });
  ctx.setKbState(kbId, null);
  return { mutationId, status: 'applied', kb: null };
}