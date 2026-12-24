import { describe, expect, it } from 'vitest';
import { buildTagTree, filterByTag, findTagNode, pinnedTagList, tagAncestors, type NoteView } from './view.ts';

const NOW = new Date(2026, 11, 19, 16, 30, 0).getTime();

function note(id: string, content: string, over: Partial<NoteView> = {}): NoteView {
  return { id, content, createdAt: NOW, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [], ...over };
}

describe('多级标签树', () => {
  it('由 #a/b/c 自动补齐前缀节点，段名与完整 key 正确', () => {
    const tree = buildTagTree([note('n1', '读 #得到/课程/万维钢 和 #得到/电子书/九诗心')]);
    expect(tree.map((n) => n.key)).toEqual(['得到']);
    const top = tree[0]!;
    expect(top.name).toBe('得到');
    expect(top.segment).toBe('得到');
    expect(top.selfCount).toBe(0);
    expect(top.totalCount).toBe(1);
    expect(top.children.map((n) => n.key).sort()).toEqual(['得到/电子书', '得到/课程']);
    const course = findTagNode(tree, '得到/课程');
    expect(course?.segment).toBe('课程');
    expect(course?.children.map((n) => n.key)).toEqual(['得到/课程/万维钢']);
    expect(course?.children[0]?.selfCount).toBe(1);
    expect(course?.children[0]?.totalCount).toBe(1);
  });

  it('selfCount 只计精确标签，totalCount 按笔记去重聚合子孙', () => {
    const notes = [
      note('n1', '#得到 #得到/课程/万维钢'),
      note('n2', '#得到/课程/万维钢'),
      note('n3', '#得到/电子书/九诗心 #得到/电子书'),
      note('n4', '#Inbox'),
      note('n5', '#得到/课程 已删除', { deletedAt: NOW }),
    ];
    const tree = buildTagTree(notes);
    const top = findTagNode(tree, '得到')!;
    expect(top.selfCount).toBe(1);
    expect(top.totalCount).toBe(3); // n1、n2、n3 去重
    expect(findTagNode(tree, '得到/课程')?.totalCount).toBe(2);
    expect(findTagNode(tree, '得到/电子书')?.selfCount).toBe(1);
    expect(findTagNode(tree, '得到/电子书')?.totalCount).toBe(1);
    expect(findTagNode(tree, '得到/课程/万维钢')?.totalCount).toBe(2);
  });

  it('同级按 totalCount 倒序，其次按名称；顶层同样排序', () => {
    const tree = buildTagTree([
      note('n1', '#得到/课程/万维钢 #得到/课程/万维钢'),
      note('n2', '#得到/课程/万维钢'),
      note('n3', '#得到/电子书/九诗心'),
      note('n4', '#Inbox #Inbox'),
      note('n5', '#Inbox'),
      note('n6', '#Inbox'),
      note('n7', '#Inbox'),
    ]);
    expect(tree.map((n) => n.key)).toEqual(['inbox', '得到']);
    const top = findTagNode(tree, '得到')!;
    expect(top.children.map((n) => n.key)).toEqual(['得到/课程', '得到/电子书']);
  });

  it('findTagNode 找不到返回 null；tagAncestors 返回从顶层到自身的 key 链', () => {
    expect(findTagNode([], 'a/b')).toBeNull();
    expect(tagAncestors('得到/课程/万维钢')).toEqual(['得到', '得到/课程', '得到/课程/万维钢']);
    expect(tagAncestors('Inbox')).toEqual(['inbox']);
  });

  it('仅作为前缀的父级也能用 /* 筛选出子孙笔记', () => {
    const notes = [note('a', '#得到/课程/万维钢'), note('b', '#得到'), note('c', '#得到笔记')];
    expect(filterByTag(notes, '得到/*').map((n) => n.id)).toEqual(['a', 'b']);
  });

  it('置顶不改变树内排序，只带上置顶与图标元数据；未置顶保持原排序', () => {
    const notes = [
      note('n1', '#Inbox'),
      note('n2', '#Inbox'),
      note('n3', '#Inbox'),
      note('n3b', '#Inbox'),
      note('n4', '#得到/课程'),
      note('n5', '#得到/电子书'),
      note('n6', '#得到/电子书'),
    ];
    const plain = buildTagTree(notes);
    expect(plain.map((n) => n.key)).toEqual(['inbox', '得到']);
    expect(plain[0]?.pinned).toBe(false);
    expect(plain[0]?.icon).toBeNull();

    const tree = buildTagTree(notes, {
      得到: { pinned: true, icon: '📚' },
      '得到/课程': { pinned: true },
      inbox: { icon: '📥' },
    });
    expect(tree.map((n) => n.key)).toEqual(['inbox', '得到']);
    expect(findTagNode(tree, '得到')?.pinned).toBe(true);
    expect(findTagNode(tree, '得到')?.icon).toBe('📚');
    expect(findTagNode(tree, 'inbox')?.icon).toBe('📥');
    expect(findTagNode(tree, '得到')?.children.map((n) => n.key)).toEqual(['得到/电子书', '得到/课程']);
    expect(findTagNode(tree, '得到/课程')?.pinned).toBe(true);
  });

  it('pinnedTagList 按树内先序收集置顶标签：显示完整路径、不带子级、保留计数与图标', () => {
    const notes = [
      note('n1', '#Inbox'),
      note('n2', '#得到/课程/万维钢'),
      note('n3', '#得到/电子书'),
      note('n4', '#得到/电子书'),
      note('n5', '#其他'),
    ];
    const tree = buildTagTree(notes, {
      得到: { pinned: true, icon: '📚' },
      '得到/课程': { pinned: true },
      '得到/课程/万维钢': { pinned: true },
    });
    const pinned = pinnedTagList(tree);
    expect(pinned.map((n) => n.key)).toEqual(['得到', '得到/课程', '得到/课程/万维钢']);
    expect(pinned.map((n) => n.segment)).toEqual(['得到', '得到/课程', '得到/课程/万维钢']);
    expect(pinned.every((n) => n.children.length === 0)).toBe(true);
    expect(pinned[0]?.icon).toBe('📚');
    expect(pinned[0]?.totalCount).toBe(3);
    expect(pinned[2]?.totalCount).toBe(1);
    expect(pinnedTagList(tree.filter((n) => n.key === '其他'))).toEqual([]);
  });

  it('同级自定义 order 优先于默认计数排序，无 order 的排在已排序之后', () => {
    const notes = [
      note('n1', '#a'),
      note('n2', '#a'),
      note('n3', '#a'),
      note('n4', '#b'),
      note('n5', '#c'),
      note('n6', '#c'),
      note('n7', '#p'),
      note('n8', '#p'),
      note('n9', '#p'),
      note('n10', '#p'),
      note('n11', '#a/子1'),
      note('n12', '#a/子2'),
      note('n13', '#a/子2'),
    ];
    const plain = buildTagTree(notes);
    expect(plain.map((n) => n.key)).toEqual(['a', 'p', 'c', 'b']);
    expect(plain[0]?.order).toBeNull();

    const tree = buildTagTree(notes, {
      b: { order: 0 },
      c: { order: 1 },
      p: { pinned: true, order: 5 },
      a: { order: 2 },
      'a/子1': { order: 1 },
      'a/子2': { order: 0 },
    });
    expect(tree.map((n) => n.key)).toEqual(['b', 'c', 'a', 'p']);
    expect(findTagNode(tree, 'a')?.order).toBe(2);
    expect(findTagNode(tree, 'a')?.children.map((n) => n.key)).toEqual(['a/子2', 'a/子1']);

    // 仅部分标签有 order：有 order 的在前，未排序的按默认计数倒序接在后面（置顶不影响顺序）
    const partial = buildTagTree(notes, { p: { pinned: true }, b: { order: 0 } });
    expect(partial.map((n) => n.key)).toEqual(['b', 'a', 'p', 'c']);
  });
});
