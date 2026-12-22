/** 冲突副本处理台（M6-06）：配对、行级差异高亮、合并建议与解决方案（纯函数，无 IO）。 */
import { graphemeLength, HARD_LENGTH_LIMIT, mergeAttachments, MAX_ATTACHMENTS } from '@note/core';
import type { NoteView } from './view.ts';

export interface ConflictPair<T extends NoteView = NoteView> {
  /** 当前卡片：服务端/远端已保存版本（左） */
  original: T;
  /** 冲突副本：本地未合并版本（右） */
  copy: T;
}

export type ConflictChoice = 'left' | 'right' | 'merge';

export interface ConflictPatch {
  content?: string;
  pinned?: boolean;
  attachmentIds?: string[];
}

export type ConflictPlanResult =
  | { ok: true; patch: ConflictPatch; copyId: string }
  | { ok: false; reason: 'empty' | 'too-long' };

export interface DiffLine {
  text: string;
  /** 该行只出现在本侧（另一侧没有同文行） */
  changed: boolean;
}

export interface ConflictDiff {
  left: DiffLine[];
  right: DiffLine[];
}

function normalizeNewlines(text: string): string {
  return text.replace(/\r\n?/g, '\n');
}

/** 列出待处理的冲突对：原卡片与副本都未删除；按副本最近改动/创建时间倒序 */
export function listConflicts<T extends NoteView>(notes: T[]): Array<ConflictPair<T>> {
  // 常见情况没有任何冲突副本：先单次扫描收集候选，避免为每张卡片建 Map
  const copies: T[] = [];
  for (const n of notes) {
    if (n.deletedAt === null && n.conflictOf !== null) copies.push(n);
  }
  if (copies.length === 0) return [];
  const byId = new Map<string, T>();
  for (const n of notes) if (n.deletedAt === null) byId.set(n.id, n);
  const pairs: Array<ConflictPair<T>> = [];
  for (const copy of copies) {
    const original = byId.get(copy.conflictOf as string);
    if (!original || original.id === copy.id) continue;
    pairs.push({ original, copy });
  }
  return pairs.sort(
    (a, b) =>
      (b.copy.updatedAt ?? b.copy.createdAt) - (a.copy.updatedAt ?? a.copy.createdAt) ||
      (a.copy.id < b.copy.id ? -1 : 1),
  );
}

export function countConflicts(notes: NoteView[]): number {
  return listConflicts(notes).length;
}

/** 并排对比：按行标出只在一侧出现的非空行（另一侧没有同文行） */
export function compareConflictLines(leftContent: string, rightContent: string): ConflictDiff {
  const leftLines = normalizeNewlines(leftContent).split('\n');
  const rightLines = normalizeNewlines(rightContent).split('\n');
  const leftSet = new Set(leftLines);
  const rightSet = new Set(rightLines);
  return {
    left: leftLines.map((text) => ({
      text,
      changed: text.trim().length > 0 && !rightSet.has(text),
    })),
    right: rightLines.map((text) => ({
      text,
      changed: text.trim().length > 0 && !leftSet.has(text),
    })),
  };
}

/** 合并预填：保留左侧全部内容，再把右侧独有（按去空白行比较）的非空行按顺序追加 */
export function unionMergeContent(leftContent: string, rightContent: string): string {
  const left = normalizeNewlines(leftContent).replace(/\s+$/u, '');
  const rightLines = normalizeNewlines(rightContent).split('\n');
  const seen = new Set(
    left
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0),
  );
  const extra: string[] = [];
  for (const line of rightLines) {
    const key = line.trim();
    if (key.length === 0 || seen.has(key)) continue;
    seen.add(key);
    extra.push(line.replace(/\s+$/u, ''));
  }
  if (extra.length === 0) return left;
  return left.length === 0 ? extra.join('\n') : `${left}\n${extra.join('\n')}`;
}

/** 附件合并：并集优先，超过 9 张时退回保留原卡片（当前）的附件 */
function mergedAttachmentIds(original: NoteView, copy: NoteView): string[] {
  if (copy.attachmentIds.length === 0) return [...original.attachmentIds];
  const merged = mergeAttachments([], original.attachmentIds, copy.attachmentIds);
  if (merged.ok) return merged.ids;
  return original.attachmentIds.slice(0, MAX_ATTACHMENTS);
}

/**
 * 解决冲突的方案：
 * - left：保留当前卡片（不改原卡片），删除副本
 * - right：采用副本正文与附件写回当前卡片，删除副本
 * - merge：把合并后的正文写回当前卡片（附件取并集），删除副本
 */
export function planConflictResolution(
  original: NoteView,
  copy: NoteView,
  choice: ConflictChoice,
  mergedContent = '',
): ConflictPlanResult {
  if (choice === 'left') return { ok: true, patch: {}, copyId: copy.id };
  if (choice === 'right') {
    return {
      ok: true,
      patch: { content: copy.content, attachmentIds: [...copy.attachmentIds] },
      copyId: copy.id,
    };
  }
  const merged = mergedContent.trim();
  if (merged.length === 0) return { ok: false, reason: 'empty' };
  if (graphemeLength(merged) > HARD_LENGTH_LIMIT) return { ok: false, reason: 'too-long' };
  return {
    ok: true,
    patch: { content: merged, attachmentIds: mergedAttachmentIds(original, copy) },
    copyId: copy.id,
  };
}
