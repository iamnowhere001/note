import { describe, expect, it } from 'vitest';
import type { TagNode } from '../notes/view.ts';
import { countTagTree, filterTagTree, firstMatchedTag, normalizeTagQuery } from './tagFilter.ts';

function node(key: string, children: TagNode[] = []): TagNode {
  const segs = key.split('/');
  return {
    key,
    name: key,
    segment: segs.at(-1) ?? key,
    selfCount: 1,
    totalCount: 1,
    pinned: false,
    icon: null,
    order: null,
    children,
  };
}

const TREE: TagNode[] = [
  node('inbox', [node('inbox/收集箱')]),
  node('得到', [node('得到/课程', [node('得到/课程/万维钢')]), node('得到/电子书', [node('得到/电子书/九诗心')])]),
  node('生活'),
];

describe('标签搜索过滤', () => {
  it('空查询返回 null；规范化会去 # 前缀、NFKC 与大小写', () => {
    expect(filterTagTree(TREE, '')).toBeNull();
    expect(filterTagTree(TREE, '   ')).toBeNull();
    expect(filterTagTree(TREE, '#')).toBeNull();
    expect(normalizeTagQuery('  #ＩＮＢＯＸ ')).toBe('inbox');
  });

  it('按段名匹配：保留祖先链且只留命中枝，计数只算命中节点', () => {
    const res = filterTagTree(TREE, '万维钢')!;
    expect(res.count).toBe(1);
    expect([...res.matched]).toEqual(['得到/课程/万维钢']);
    expect(res.nodes.map((n) => n.key)).toEqual(['得到']);
    expect(res.nodes[0]!.children.map((n) => n.key)).toEqual(['得到/课程']);
    expect(res.nodes[0]!.children[0]!.children.map((n) => n.key)).toEqual(['得到/课程/万维钢']);
  });

  it('父级命中保留完整子树，但只计父级自身；子级不因路径含父名而全部计入', () => {
    const res = filterTagTree(TREE, '得到')!;
    expect(res.count).toBe(1);
    expect(res.nodes.map((n) => n.key)).toEqual(['得到']);
    expect(res.nodes[0]!.children).toHaveLength(2);
    const box = filterTagTree(TREE, 'IN')!;
    expect([...box.matched]).toEqual(['inbox']);
    expect(box.nodes[0]!.children.map((n) => n.key)).toEqual(['inbox/收集箱']);
  });

  it('含 / 的查询按完整路径匹配（含子孙）', () => {
    const res = filterTagTree(TREE, '得到/电子书')!;
    expect([...res.matched]).toEqual(['得到/电子书', '得到/电子书/九诗心']);
    expect(res.count).toBe(2);
    expect(res.nodes[0]!.children.map((n) => n.key)).toEqual(['得到/电子书']);
    expect(res.nodes[0]!.children[0]!.children.map((n) => n.key)).toEqual(['得到/电子书/九诗心']);
    expect(filterTagTree(TREE, '得到/不存在')!.count).toBe(0);
  });

  it('无匹配返回空树；firstMatchedTag 按展示顺序取第一个命中；countTagTree 统计全部节点', () => {
    const none = filterTagTree(TREE, 'zzz')!;
    expect(none.nodes).toEqual([]);
    expect(none.count).toBe(0);
    expect(firstMatchedTag(none)).toBeNull();
    const res = filterTagTree(TREE, '九诗心')!;
    expect(firstMatchedTag(res)).toBe('得到/电子书/九诗心');
    expect(countTagTree(TREE)).toBe(8);
    expect(countTagTree([])).toBe(0);
  });
});
