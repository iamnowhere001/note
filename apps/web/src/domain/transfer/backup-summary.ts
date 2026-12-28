/** 导入备份预览的内容概要（从 backupImport 拆出，避免单文件超 400 行红线）。 */
import { uniqueTags } from '@note/core';
import type { LocalNote } from '@note/sync';
import type { StoreSnapshot } from './snapshot.ts';
import { activeDocsAttachmentIds, type DocsBundle } from './docs-bundle.ts';

export const PREVIEW_LIMIT = 3;

export interface BackupNotePreview {
  createdAt: number;
  content: string;
  pinned: boolean;
  attachmentCount: number;
}

export function summarizeSnapshot(
  snapshot: StoreSnapshot,
  docs?: DocsBundle | null,
): {
  counts: {
    total: number;
    active: number;
    trashed: number;
    chars: number;
    tags: number;
    attachmentRefs: number;
    knowledgeBases: number;
    docs: number;
  };
  oldestAt: number | null;
  newestAt: number | null;
  preview: BackupNotePreview[];
  referencedIds: Set<string>;
} {
  const notes = Object.values(snapshot.notes);
  const referencedIds = new Set<string>();
  const tagNames = new Set<string>();
  let active = 0;
  let chars = 0;
  let oldestAt: number | null = null;
  let newestAt: number | null = null;
  const activeNotes: LocalNote[] = [];
  for (const note of notes) {
    if (note.deletedAt !== null) continue;
    active += 1;
    activeNotes.push(note);
    chars += [...note.content.replace(/\s+/gu, '')].length;
    for (const tag of uniqueTags(note.content)) tagNames.add(tag.name);
    for (const id of note.attachmentIds) referencedIds.add(id);
    if (oldestAt === null || note.createdAt < oldestAt) oldestAt = note.createdAt;
    if (newestAt === null || note.createdAt > newestAt) newestAt = note.createdAt;
  }
  for (const id of activeDocsAttachmentIds(docs)) referencedIds.add(id);
  const activeKbIds = new Set((docs?.kbs ?? []).filter((k) => k.deletedAt === null).map((k) => k.id));
  const activeDocs = (docs?.docs ?? []).filter((d) => d.deletedAt === null && activeKbIds.has(d.kbId));
  activeNotes.sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return {
    counts: {
      total: notes.length,
      active,
      trashed: notes.length - active,
      chars,
      tags: tagNames.size,
      attachmentRefs: referencedIds.size,
      knowledgeBases: (docs?.kbs ?? []).filter((k) => k.deletedAt === null).length,
      docs: activeDocs.length,
    },
    oldestAt,
    newestAt,
    referencedIds,
    preview: activeNotes.slice(0, PREVIEW_LIMIT).map((n) => ({
      createdAt: n.createdAt,
      content: n.content,
      pinned: n.pinned,
      attachmentCount: n.attachmentIds.length,
    })),
  };
}