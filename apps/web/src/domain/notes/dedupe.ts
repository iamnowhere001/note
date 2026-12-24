/**
 * 设置 · 笔记去重（纯逻辑，无 IO）。
 * 口径：未删除、无冲突、非时间胶囊的普通笔记，创建时间相同且正文相同（换行统一、去首尾空白）即视为重复。
 * 每组保留一张信息最全的笔记（优先已同步，其次置顶、附件数、最近更新），其余移入回收站；附件取并集、置顶取或。
 */
import { MAX_ATTACHMENTS } from '@note/core';

export const DEDUPE_PREVIEW_LIMIT = 5;

export interface DedupeNote {
  id: string;
  content: string;
  createdAt: number;
  updatedAt?: number;
  pinned: boolean;
  deletedAt: number | null;
  conflictOf: string | null;
  attachmentIds: string[];
  unlockAt?: number | null;
  serverRev?: number;
  neverSynced?: boolean;
}

export interface DuplicateGroup {
  /** 去重键（创建时间 + 归整后的完整正文），仅在本机扫描中使用 */
  key: string;
  keeperId: string;
  duplicateIds: string[];
  /** 组内笔记总数（含保留笔记） */
  count: number;
  createdAt: number;
  /** 保留笔记的原始正文（预览用） */
  content: string;
  /** 合并后的置顶状态 */
  pinned: boolean;
  /** 合并后的附件（保持顺序、去重、最多 MAX_ATTACHMENTS 张） */
  attachmentIds: string[];
}

export interface DedupePlan {
  groups: DuplicateGroup[];
  groupCount: number;
  duplicateCount: number;
  /** 参与去重检查的普通笔记数 */
  scannedCount: number;
}

export interface DuplicatePreviewItem {
  keeperId: string;
  count: number;
  content: string;
  createdAt: number;
  pinned: boolean;
  attachmentCount: number;
}

export interface DuplicateScanResult {
  groupCount: number;
  duplicateCount: number;
  scannedCount: number;
  /** 最多 DEDUPE_PREVIEW_LIMIT 组，避免设置页持有全量重复正文 */
  groups: DuplicatePreviewItem[];
}

export interface DedupeKeeperPatch {
  id: string;
  before: { pinned?: boolean; attachmentIds?: string[] };
  after: { pinned?: boolean; attachmentIds?: string[] };
}

export interface DedupeUndo {
  /** 本次清理写入回收站的时间戳：撤销时只恢复仍停在这一批的笔记 */
  deletedAt: number;
  duplicateIds: string[];
  keeperPatches: DedupeKeeperPatch[];
}

export interface DuplicateCleanupResult {
  ok: boolean;
  /** 实际有笔记被移入回收站的重复组数 */
  groups: number;
  removed: number;
  undo: DedupeUndo | null;
}

export interface DuplicateUndoResult {
  ok: boolean;
  restored: number;
}

/** 正文归整：换行统一为 \n 并去掉首尾空白（与 flomo 导入去重口径一致） */
export function normalizeDedupeContent(content: string): string {
  return content.replace(/\r\n?/g, '\n').trim();
}

/** 去重键：创建时间 + 归整后的完整正文（不做哈希，避免碰撞误删） */
export function dedupeKey(createdAt: number, content: string): string {
  return `${createdAt}\u0000${normalizeDedupeContent(content)}`;
}

function isEligible(note: DedupeNote): boolean {
  return note.deletedAt === null && note.conflictOf === null && (note.unlockAt ?? null) === null;
}

/** 保留优先级：已同步 > 置顶 > 附件多 > 最近更新 > id 字典序（保证结果确定） */
function keeperRank(note: DedupeNote): [number, number, number, number] {
  const synced = (note.serverRev ?? 0) > 0 && note.neverSynced !== true ? 1 : 0;
  return [synced, note.pinned ? 1 : 0, note.attachmentIds.length, note.updatedAt ?? note.createdAt];
}

function compareKeeper(a: DedupeNote, b: DedupeNote): number {
  const ra = keeperRank(a);
  const rb = keeperRank(b);
  for (let i = 0; i < ra.length; i += 1) {
    const diff = (rb[i] ?? 0) - (ra[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function mergeAttachmentIds(members: DedupeNote[], keeper: DedupeNote): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (id: string) => {
    if (seen.has(id) || out.length >= MAX_ATTACHMENTS) return;
    seen.add(id);
    out.push(id);
  };
  for (const id of keeper.attachmentIds) push(id);
  const rest = members
    .filter((member) => member.id !== keeper.id)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const member of rest) for (const id of member.attachmentIds) push(id);
  return out;
}

/** 扫描普通笔记并生成去重计划（不写库） */
export function planDedupe(notes: DedupeNote[]): DedupePlan {
  const buckets = new Map<string, DedupeNote[]>();
  let scannedCount = 0;
  for (const note of notes) {
    if (!isEligible(note) || !Number.isFinite(note.createdAt)) continue;
    const normalized = normalizeDedupeContent(note.content);
    if (!normalized) continue;
    scannedCount += 1;
    const key = `${note.createdAt}\u0000${normalized}`;
    const bucket = buckets.get(key);
    if (bucket) bucket.push(note);
    else buckets.set(key, [note]);
  }

  const groups: DuplicateGroup[] = [];
  for (const [key, bucket] of buckets) {
    if (bucket.length < 2) continue;
    const members = [...bucket].sort(compareKeeper);
    const keeper = members[0]!;
    groups.push({
      key,
      keeperId: keeper.id,
      duplicateIds: members
        .slice(1)
        .map((member) => member.id)
        .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
      count: members.length,
      createdAt: keeper.createdAt,
      content: keeper.content,
      pinned: members.some((member) => member.pinned),
      attachmentIds: mergeAttachmentIds(members, keeper),
    });
  }
  groups.sort(
    (a, b) =>
      b.createdAt - a.createdAt ||
      b.count - a.count ||
      (a.keeperId < b.keeperId ? -1 : a.keeperId > b.keeperId ? 1 : 0),
  );
  return {
    groups,
    groupCount: groups.length,
    duplicateCount: groups.reduce((sum, group) => sum + group.duplicateIds.length, 0),
    scannedCount,
  };
}

/** 把去重计划压成设置页预览：只带前 DEDUPE_PREVIEW_LIMIT 组 */
export function summarizeDedupe(plan: DedupePlan): DuplicateScanResult {
  return {
    groupCount: plan.groupCount,
    duplicateCount: plan.duplicateCount,
    scannedCount: plan.scannedCount,
    groups: plan.groups.slice(0, DEDUPE_PREVIEW_LIMIT).map((group) => ({
      keeperId: group.keeperId,
      count: group.count,
      content: group.content,
      createdAt: group.createdAt,
      pinned: group.pinned,
      attachmentCount: group.attachmentIds.length,
    })),
  };
}
