import { describe, expect, it } from 'vitest';
import type { TagNode } from '../notes/view.ts';
import {
  canDropTag,
  canMoveTag,
  defaultSortTree,
  findSortNode,
  moveTagBy,
  moveTagTo,
  orderFromSortTree,
  parentKeys,
  sameSortTree,
  siblingIndexOf,
  toSortTree,
} from './tagSort.ts';

function node(key: string, totalCount: number, extra: Partial<TagNode> = {}): TagNode {
  const segs = key.split('/');
  return {
    key,
    name: key,
    segment: segs.at(-1) ?? key,
    selfCount: totalCount,
    totalCount,
    pinned: false,
    icon: null,
    order: null,
    children: [],
    ...extra,
  };
}

describe('标签排序纯逻辑', () => {
  it('默认排序：按卡片数倒序、名称升序，忽略已有自定义顺序（置顶不影响顺序）', () => {
    const tree = [
      node('a', 1, { order: 0 }),
      node('b', 5, { order: 2 }),
      node('c', 5, { order: 1 }),
      node('p', 1, { pinned: true, order: 9 }),
    ];
    const sorted = defaultSortTree(tree);
    expect(sorted.map((n) => n.key)).toEqual(['b', 'c', 'a', 'p']);
    expect(sorted.every((n) => n.children.length === 0)).toBe(true);
  });

  it('同级上下移动一格，不修改原树；越界时原样返回', () => {
    const tree = [
      node('a', 3, { pinned: true }),
      node('b', 2, { pinned: true }),
      node('c', 1),
    ];
    const moved = moveTagBy(tree, 'b', -1);
    expect(moved.map((n) => n.key)).toEqual(['b', 'a', 'c']);
    expect(tree.map((n) => n.key)).toEqual(['a', 'b', 'c']);
    expect(moveTagBy(tree, 'b', 1).map((n) => n.key)).toEqual(['a', 'c', 'b']);
    expect(moveTagBy(tree, 'c', -1).map((n) => n.key)).toEqual(['a', 'c', 'b']);
    expect(moveTagBy(tree, 'a', -1)).toBe(tree);
    expect(moveTagBy(tree, 'c', 1)).toBe(tree);
    expect(canMoveTag(tree, 'b', -1)).toBe(true);
    expect(canMoveTag(tree, 'c', -1)).toBe(true);
    expect(canMoveTag(tree, 'a', 1)).toBe(true);
    expect(canMoveTag(tree, 'c', 1)).toBe(false);
    expect(canMoveTag(tree, 'a', -1)).toBe(false);
    expect(moveTagBy(tree, 'missing', 1)).toBe(tree);
  });

  it('子级只在同一父级内移动，不影响父级顺序', () => {
    const tree = [
      node('a', 2, { children: [node('a/x', 1), node('a/y', 1)] }),
      node('b', 1),
    ];
    const moved = moveTagBy(tree, 'a/y', -1);
    expect(moved.map((n) => n.key)).toEqual(['a', 'b']);
    expect(moved[0]!.children.map((n) => n.key)).toEqual(['a/y', 'a/x']);
    expect(siblingIndexOf(moved, 'a/x')).toBe(1);
    expect(siblingIndexOf(moved, 'nope')).toBe(-1);
  });

  it('拖放只允许同级：before/after 生效，跨父级、自身返回原树', () => {
    const tree = [
      node('a', 1, { children: [node('a/x', 1)] }),
      node('b', 1),
      node('c', 1),
      node('p', 1, { pinned: true }),
    ];
    expect(canDropTag(tree, 'c', 'a')).toBe(true);
    expect(canDropTag(tree, 'a', 'p')).toBe(true);
    expect(canDropTag(tree, 'a/x', 'b')).toBe(false);
    expect(canDropTag(tree, 'a', 'a')).toBe(false);
    expect(moveTagTo(tree, 'c', 'a', 'before').map((n) => n.key)).toEqual(['c', 'a', 'b', 'p']);
    expect(moveTagTo(tree, 'a', 'c', 'after').map((n) => n.key)).toEqual(['b', 'c', 'a', 'p']);
    expect(moveTagTo(tree, 'p', 'a', 'before').map((n) => n.key)).toEqual(['p', 'a', 'b', 'c']);
    expect(moveTagTo(tree, 'a/x', 'b', 'after')).toBe(tree);
  });

  it('导出每级连续序号；sameSortTree 比较结构顺序而非名称', () => {
    const tree = [
      node('a', 1, { name: '甲', children: [node('a/x', 1), node('a/y', 1)] }),
      node('b', 1, { name: '乙' }),
    ];
    expect(orderFromSortTree(tree)).toEqual({ a: 0, 'a/x': 0, 'a/y': 1, b: 1 });
    const copy = toSortTree(tree);
    expect(sameSortTree(tree, copy)).toBe(true);
    expect(sameSortTree(tree, moveTagBy(tree, 'b', -1))).toBe(false);
    expect(sameSortTree(tree, [node('a', 9, { children: [node('a/x', 1), node('a/y', 1)] }), node('b', 2)])).toBe(true);
  });

  it('排序树保留卡片数供弹窗对照；按 key 找节点；列出带子级的父标签', () => {
    const tree = [
      node('a', 5, { children: [node('a/x', 2, { children: [node('a/x/i', 1)] }), node('a/y', 3)] }),
      node('b', 4),
    ];
    const sort = toSortTree(tree);
    expect(sort[0]!.totalCount).toBe(5);
    expect(sort[0]!.children[0]!.totalCount).toBe(2);
    expect(defaultSortTree(tree).map((n) => n.totalCount)).toEqual([5, 4]);
    expect(findSortNode(sort, 'a/x')?.name).toBe('a/x');
    expect(findSortNode(sort, 'a/x/i')?.totalCount).toBe(1);
    expect(findSortNode(sort, 'nope')).toBeNull();
    expect(parentKeys(sort)).toEqual(['a', 'a/x']);
    expect(parentKeys([node('b', 4)])).toEqual([]);
  });
});
