/** 顶层块类型推导（M93-01）：从文档顶层节点得到可切换的块类型、是否列表（可缩进）、是否可转换（表格 / 分割线等不可转）。 */
import type { ToolbarBlock } from './toolbar.ts';

export type TopBlockKind = ToolbarBlock | 'other';

export interface TopBlockInfo {
  kind: TopBlockKind;
  /** 可参与块类型切换（列表、标题、正文、引用、代码块） */
  canTurn: boolean;
  /** 位于列表外层：支持增加 / 减少缩进 */
  isList: boolean;
}

export interface TopBlockNodeLike {
  type: { name: string };
  attrs: Record<string, unknown>;
  childCount: number;
  child(index: number): TopBlockNodeLike;
}

export interface TopBlockDocLike {
  childCount: number;
  child(index: number): TopBlockNodeLike;
}

const TURN_NAMES = new Set(['paragraph', 'heading', 'bullet_list', 'ordered_list', 'blockquote', 'code_block']);

function headingKind(node: TopBlockNodeLike): ToolbarBlock {
  const level = Number(node.attrs.level ?? 1);
  if (level <= 1) return 'h1';
  if (level === 2) return 'h2';
  if (level === 3) return 'h3';
  if (level === 4) return 'h4';
  return 'h5';
}

function listKind(node: TopBlockNodeLike): TopBlockKind {
  const item = node.childCount > 0 ? node.child(0) : null;
  const checked = item?.attrs.checked;
  if (node.type.name === 'ordered_list') return checked !== null && checked !== undefined ? 'task' : 'ordered';
  return checked !== null && checked !== undefined ? 'task' : 'bullet';
}

export function topBlockInfo(doc: TopBlockDocLike, index: number): TopBlockInfo {
  if (index < 0 || index >= doc.childCount) return { kind: 'other', canTurn: false, isList: false };
  const node = doc.child(index);
  const name = node.type.name;
  const canTurn = TURN_NAMES.has(name);
  const isList = name === 'bullet_list' || name === 'ordered_list';
  if (name === 'paragraph') return { kind: 'paragraph', canTurn, isList: false };
  if (name === 'heading') return { kind: headingKind(node), canTurn, isList: false };
  if (isList) return { kind: listKind(node), canTurn, isList: true };
  if (name === 'blockquote') return { kind: 'quote', canTurn, isList: false };
  if (name === 'code_block') return { kind: 'code', canTurn, isList: false };
  return { kind: 'other', canTurn: false, isList: false };
}
