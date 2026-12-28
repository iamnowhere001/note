/** 每周逻辑备份的文档段（ADR-0061）：把知识库 / 文档快照转成 JSONL 行，与卡片备份同格式。 */
import type { LocalDoc, LocalKb } from '@note/sync';
import type { DocsBundle } from './docs-bundle.ts';

export interface BackupKbLine {
  type: 'kb';
  id: string;
  title: string;
  description: string;
  icon: string | null;
  sortOrder: number;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
  rev: number;
}

export interface BackupDocLine {
  type: 'doc';
  id: string;
  kbId: string;
  parentId: string | null;
  title: string;
  content: string;
  icon: string | null;
  sortOrder: number;
  pinned: boolean;
  createdAt: number;
  clientCreatedAt: number;
  updatedAt: number;
  deletedAt: number | null;
  conflictOf: string | null;
  attachmentIds: string[];
  rev: number;
}

export interface DocBackupLines {
  kbs: BackupKbLine[];
  docs: BackupDocLine[];
}

function kbLineOf(kb: LocalKb): BackupKbLine {
  return {
    type: 'kb',
    id: kb.id,
    title: kb.title,
    description: kb.description,
    icon: kb.icon,
    sortOrder: kb.sortOrder,
    pinned: kb.pinned,
    createdAt: kb.createdAt,
    updatedAt: kb.updatedAt,
    deletedAt: kb.deletedAt,
    rev: kb.serverRev > 0 ? kb.serverRev : 1,
  };
}

function docLineOf(doc: LocalDoc): BackupDocLine {
  return {
    type: 'doc',
    id: doc.id,
    kbId: doc.kbId,
    parentId: doc.parentId,
    title: doc.title,
    content: doc.content,
    icon: doc.icon,
    sortOrder: doc.sortOrder,
    pinned: doc.pinned,
    createdAt: doc.createdAt,
    clientCreatedAt: doc.clientCreatedAt,
    updatedAt: doc.updatedAt,
    deletedAt: doc.deletedAt,
    conflictOf: doc.conflictOf,
    attachmentIds: [...doc.attachmentIds],
    rev: doc.serverRev > 0 ? doc.serverRev : 1,
  };
}

/** 按 id 排序生成 kb / doc 行（含回收站墓碑，保证恢复后树结构一致） */
export function buildDocBackupLines(bundle: DocsBundle): DocBackupLines {
  const kbs = [...bundle.kbs].sort((a, b) => a.id.localeCompare(b.id)).map(kbLineOf);
  const docs = [...bundle.docs].sort((a, b) => a.id.localeCompare(b.id)).map(docLineOf);
  return { kbs, docs };
}

/** 活跃文档 → 附件 id 的首个归属文档（用于 attachment 行的 docId） */
export function docAttachmentOwners(bundle: DocsBundle): Map<string, string> {
  const activeKbIds = new Set(bundle.kbs.filter((k) => k.deletedAt === null).map((k) => k.id));
  const owners = new Map<string, string>();
  for (const doc of bundle.docs) {
    if (doc.deletedAt !== null || !activeKbIds.has(doc.kbId)) continue;
    for (const id of doc.attachmentIds) if (!owners.has(id)) owners.set(id, doc.id);
  }
  return owners;
}