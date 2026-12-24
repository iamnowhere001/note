/** 知识库/文档服务端行与快照（ADR-0050 / M66-02） */
import type { DocPutPayload, DocSnapshot, KbPutPayload, KbSnapshot } from '@note/core';
import { DOC_LIMITS } from '@note/core';
import { idsOf } from './notes.ts';

export interface KbRow {
  id: string;
  title: string;
  description: string;
  icon: string | null;
  sort_order: number;
  pinned: number;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  rev: number;
  last_device_id: string;
}

export interface DocRow {
  id: string;
  kb_id: string;
  parent_id: string | null;
  title: string;
  content: string;
  icon: string | null;
  attachments_json: string;
  sort_order: number;
  pinned: number;
  created_at: number;
  client_created_at: number;
  updated_at: number;
  deleted_at: number | null;
  conflict_of: string | null;
  rev: number;
  last_device_id: string;
}

export function kbSnapshotOf(row: KbRow): KbSnapshot {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    icon: row.icon,
    sortOrder: row.sort_order,
    pinned: row.pinned === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    rev: row.rev,
  };
}

export function docSnapshotOf(row: DocRow): DocSnapshot {
  return {
    id: row.id,
    kbId: row.kb_id,
    parentId: row.parent_id,
    title: row.title,
    content: row.content,
    icon: row.icon,
    sortOrder: row.sort_order,
    pinned: row.pinned === 1,
    createdAt: row.created_at,
    clientCreatedAt: row.client_created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    conflictOf: row.conflict_of,
    attachmentIds: idsOf(row.attachments_json),
    rev: row.rev,
  };
}

/** 文档字段完全一致（幂等吸收判定，不含 rev / updatedAt / 服务器时钟） */
export function sameDoc(row: DocRow, payload: DocPutPayload): boolean {
  const ids = idsOf(row.attachments_json);
  if (ids.length !== payload.attachmentIds.length) return false;
  if (!ids.every((id, i) => id === payload.attachmentIds[i])) return false;
  return (
    row.kb_id === payload.kbId &&
    row.parent_id === payload.parentId &&
    row.title === payload.title &&
    row.content === payload.content &&
    (row.icon ?? null) === (payload.icon ?? null) &&
    row.sort_order === payload.sortOrder &&
    (row.pinned === 1) === payload.pinned &&
    row.deleted_at === payload.deletedAt &&
    (row.conflict_of ?? null) === (payload.conflictOf ?? null)
  );
}

/** 知识库元数据完全一致（幂等吸收判定） */
export function sameKb(row: KbRow, payload: KbPutPayload): boolean {
  return (
    row.title === payload.title &&
    row.description === payload.description &&
    (row.icon ?? null) === (payload.icon ?? null) &&
    row.sort_order === payload.sortOrder &&
    (row.pinned === 1) === payload.pinned &&
    row.deleted_at === payload.deletedAt
  );
}

/** 冲突副本标题：在 200 码元上限内截断并追加「（冲突副本）」，不切断代理对 */
export function conflictDocTitle(title: string): string {
  const suffix = '（冲突副本）';
  const room = DOC_LIMITS.docTitle - suffix.length;
  if (title.length <= room) return `${title}${suffix}`;
  let cut = title.slice(0, room);
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) cut = cut.slice(0, -1);
  return `${cut}${suffix}`;
}