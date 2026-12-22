/** 标签自定义排序的纯逻辑：同级移动、拖放、默认排序与序号导出；不读写存储。 */
import type { TagNode } from '../notes/view.ts';

export interface SortNode {
  key: string;
  name: string;
  segment: string;
  icon: string | null;
  pinned: boolean;
  /** 自身及子标签下的去重卡片数（沿用标签树的计数口径，供排序时对照） */
  totalCount: number;
  children: SortNode[];
}

/** 当前树顺序 → 可编辑排序树（保留元数据与计数） */
export function toSortTree(nodes: TagNode[]): SortNode[] {
  return nodes.map((n) => ({
    key: n.key,
    name: n.name,
    segment: n.segment,
    icon: n.icon,
    pinned: n.pinned,
    totalCount: n.totalCount,
    children: toSortTree(n.children),
  }));
}

/** 默认排序：置顶在前，其余按卡片数倒序、名称升序；忽略已有自定义顺序 */
export function defaultSortTree(nodes: TagNode[]): SortNode[] {
  return [...nodes]
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.totalCount - a.totalCount || a.name.localeCompare(b.name, 'zh-CN');
    })
    .map((n) => ({
      key: n.key,
      name: n.name,
      segment: n.segment,
      icon: n.icon,
      pinned: n.pinned,
      totalCount: n.totalCount,
      children: defaultSortTree(n.children),
    }));
}

interface SiblingRef {
  parentKey: string | null;
  list: SortNode[];
  index: number;
}

function findSiblings(list: SortNode[], key: string, parentKey: string | null = null): SiblingRef | null {
  for (let i = 0; i < list.length; i += 1) {
    const node = list[i]!;
    if (node.key === key) return { parentKey, list, index: i };
    const child = findSiblings(node.children, key, node.key);
    if (child) return child;
  }
  return null;
}

function replaceSiblings(
  tree: SortNode[],
  parentKey: string | null,
  update: (list: SortNode[]) => SortNode[],
): SortNode[] {
  if (parentKey === null) return update(tree);
  return tree.map((n) =>
    n.key === parentKey
      ? { ...n, children: update(n.children) }
      : { ...n, children: replaceSiblings(n.children, parentKey, update) },
  );
}

/** 同级内上移/下移一格；越界或跨置顶边界时原样返回 */
export function moveTagBy(tree: SortNode[], key: string, delta: -1 | 1): SortNode[] {
  const ref = findSiblings(tree, key);
  if (!ref) return tree;
  const target = ref.index + delta;
  if (target < 0 || target >= ref.list.length) return tree;
  if (ref.list[target]!.pinned !== ref.list[ref.index]!.pinned) return tree;
  const next = [...ref.list];
  [next[ref.index], next[target]] = [next[target]!, next[ref.index]!];
  return replaceSiblings(tree, ref.parentKey, () => next);
}

/** 是否可在同级内上/下移动（供按钮禁用态） */
export function canMoveTag(tree: SortNode[], key: string, delta: -1 | 1): boolean {
  const ref = findSiblings(tree, key);
  if (!ref) return false;
  const target = ref.index + delta;
  if (target < 0 || target >= ref.list.length) return false;
  return ref.list[target]!.pinned === ref.list[ref.index]!.pinned;
}

/** 是否可把 dragKey 拖到 targetKey 前/后：必须同一父级、同一置顶分组且不是自身 */
export function canDropTag(tree: SortNode[], dragKey: string, targetKey: string): boolean {
  if (dragKey === targetKey) return false;
  const from = findSiblings(tree, dragKey);
  const to = findSiblings(tree, targetKey);
  if (!from || !to || from.parentKey !== to.parentKey) return false;
  return from.list[from.index]!.pinned === to.list[to.index]!.pinned;
}

/** 把 dragKey 移到 targetKey 的前/后（仅同级同组） */
export function moveTagTo(
  tree: SortNode[],
  dragKey: string,
  targetKey: string,
  position: 'before' | 'after',
): SortNode[] {
  if (!canDropTag(tree, dragKey, targetKey)) return tree;
  const from = findSiblings(tree, dragKey)!;
  const drag = from.list[from.index]!;
  const next = from.list.filter((n) => n.key !== dragKey);
  const ti = next.findIndex((n) => n.key === targetKey);
  if (ti < 0) return tree;
  next.splice(position === 'before' ? ti : ti + 1, 0, drag);
  return replaceSiblings(tree, from.parentKey, () => next);
}

/** 按 key 取节点（含子级）；找不到返回 null */
export function findSortNode(tree: SortNode[], key: string): SortNode | null {
  const stack = [...tree];
  while (stack.length > 0) {
    const node = stack.pop()!;
    if (node.key === key) return node;
    stack.push(...node.children);
  }
  return null;
}

/** 所有带子级的节点 key（供「展开全部 / 收起全部」） */
export function parentKeys(tree: SortNode[]): string[] {
  const out: string[] = [];
  const walk = (list: SortNode[]) => {
    for (const n of list) {
      if (n.children.length > 0) {
        out.push(n.key);
        walk(n.children);
      }
    }
  };
  walk(tree);
  return out;
}

/** 同级序号（0 起）；找不到返回 -1 */
export function siblingIndexOf(tree: SortNode[], key: string): number {
  return findSiblings(tree, key)?.index ?? -1;
}

/** 导出「标签 key → 同级序号」，用于写入 tagMeta.order */
export function orderFromSortTree(tree: SortNode[]): Record<string, number> {
  const out: Record<string, number> = {};
  const walk = (list: SortNode[]) => {
    list.forEach((n, i) => {
      out[n.key] = i;
      walk(n.children);
    });
  };
  walk(tree);
  return out;
}

/** 两棵排序树是否同级顺序完全一致（用于判断是否已恢复默认） */
export function sameSortTree(a: SortNode[], b: SortNode[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((n, i) => n.key === b[i]!.key && sameSortTree(n.children, b[i]!.children));
}
