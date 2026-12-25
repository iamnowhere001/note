import { describe, expect, it } from 'vitest';
import { buildOutlineTree, outlineAncestors, outlineGroupIds, pickActiveHeading, pickHeadingTarget, type OutlineEntry } from './outline.ts';

const toc: OutlineEntry[] = [
  { id: 'intro', depth: 1, text: '引言' },
  { id: 'install', depth: 2, text: '安装' },
  { id: 'use', depth: 2, text: '使用' },
];

describe('标题锚点目标', () => {
  it('命中返回 id，未知 slug 或空返回 null', () => {
    expect(pickHeadingTarget(toc, 'install')).toBe('install');
    expect(pickHeadingTarget(toc, 'missing')).toBeNull();
    expect(pickHeadingTarget(toc, null)).toBeNull();
    expect(pickHeadingTarget([], 'x')).toBeNull();
  });
});

describe('大纲滚动高亮', () => {
  it('选最后一个已越过顶部偏移的标题', () => {
    expect(pickActiveHeading(toc, [-200, 160, 400], 120)).toBe('intro');
    expect(pickActiveHeading(toc, [-400, -10, 160], 120)).toBe('install');
    expect(pickActiveHeading(toc, [-500, -200, 60], 120)).toBe('use');
  });

  it('还没滚到任何标题时高亮第一个；空大纲返回 null', () => {
    expect(pickActiveHeading(toc, [200, 400, 600], 120)).toBe('intro');
    expect(pickActiveHeading([], [], 120)).toBeNull();
  });

  it('缺失位置的标题跳过，不影响已命中项', () => {
    expect(pickActiveHeading(toc, [-10, null, 400], 120)).toBe('intro');
  });
});

describe('大纲嵌套树', () => {
  it('按深度把子标题挂到最近祖先下，平级标题不嵌套', () => {
    const tree = buildOutlineTree(toc);
    expect(tree.map((n) => n.entry.id)).toEqual(['intro']);
    expect(tree[0]?.children.map((n) => n.entry.id)).toEqual(['install', 'use']);
  });

  it('首项深度不是 1 时仍作为顶层，深度跳跃只降一级', () => {
    const odd: OutlineEntry[] = [
      { id: 'a', depth: 2, text: 'A' },
      { id: 'b', depth: 1, text: 'B' },
      { id: 'c', depth: 3, text: 'C' },
      { id: 'd', depth: 2, text: 'D' },
    ];
    const tree = buildOutlineTree(odd);
    expect(tree.map((n) => n.entry.id)).toEqual(['a', 'b']);
    expect(tree[1]?.children.map((n) => n.entry.id)).toEqual(['c', 'd']);
  });

  it('返回目标标题的祖先链，顶层或缺失为空', () => {
    const nested: OutlineEntry[] = [
      { id: 'a', depth: 1, text: 'A' },
      { id: 'b', depth: 2, text: 'B' },
      { id: 'c', depth: 3, text: 'C' },
      { id: 'd', depth: 1, text: 'D' },
    ];
    expect(outlineAncestors(nested, 'c')).toEqual(['a', 'b']);
    expect(outlineAncestors(nested, 'a')).toEqual([]);
    expect(outlineAncestors(nested, 'missing')).toEqual([]);
  });

  it('四级标题挂到三级标题下，形成四级层级链路', () => {
    const deep: OutlineEntry[] = [
      { id: 'a', depth: 1, text: 'A' },
      { id: 'b', depth: 2, text: 'B' },
      { id: 'c', depth: 3, text: 'C' },
      { id: 'd', depth: 4, text: 'D' },
    ];
    const tree = buildOutlineTree(deep);
    expect(tree[0]?.children[0]?.children[0]?.children[0]?.entry.id).toBe('d');
  });

  it('列出全部有子级的分组标题 id，供全部折叠 / 全部展开使用', () => {
    const nested: OutlineEntry[] = [
      { id: 'a', depth: 1, text: 'A' },
      { id: 'b', depth: 2, text: 'B' },
      { id: 'c', depth: 3, text: 'C' },
      { id: 'd', depth: 1, text: 'D' },
    ];
    expect(outlineGroupIds(nested)).toEqual(['a', 'b']);
    expect(outlineGroupIds(toc)).toEqual(['intro']);
    expect(outlineGroupIds([])).toEqual([]);
  });
});
