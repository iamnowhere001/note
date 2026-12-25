import { describe, expect, it } from 'vitest';
import type { LocalDoc, LocalKb } from '@note/sync';
import {
  compareDocsBy,
  continueReadingTarget,
  dirRows,
  displayedOrderPatches,
  docFreshness,
  filterKbs,
  kbOverviewSummaries,
  kbStats,
  overviewGroups,
  searchTree,
  sortedTree,
  tocRows,
  visibleKbs,
} from './kbView.ts';

let seq = 0;
function kb(over: Partial<LocalKb> & { id: string }): LocalKb {
  seq += 1;
  return {
    title: over.id,
    description: '',
    icon: null,
    sortOrder: seq * 1024,
    pinned: false,
    createdAt: seq,
    updatedAt: seq,
    deletedAt: null,
    serverRev: 1,
    dirty: false,
    localEditSeq: 0,
    neverSynced: false,
    ...over,
  };
}

let dseq = 0;
function doc(over: Partial<LocalDoc> & { id: string }): LocalDoc {
  dseq += 1;
  return {
    kbId: 'kb1',
    parentId: null,
    title: over.id,
    content: '',
    icon: null,
    sortOrder: 1024,
    pinned: false,
    createdAt: dseq,
    clientCreatedAt: dseq,
    updatedAt: dseq,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    serverRev: 1,
    dirty: false,
    localEditSeq: 0,
    neverSynced: false,
    ...over,
  };
}

describe('知识库总览视图', () => {
  it('过滤已删知识库；常用只含置顶；过滤匹配名称或描述且忽略大小写', () => {
    const kbs = [
      kb({ id: 'k1', title: '工作手册', pinned: true, sortOrder: 2048 }),
      kb({ id: 'k2', title: '读书笔记', description: 'Work log' }),
      kb({ id: 'k3', title: '已删', deletedAt: 9 }),
      kb({ id: 'k4', title: '置顶二', pinned: true, sortOrder: 1024 }),
    ];
    expect(visibleKbs(kbs).map((k) => k.id)).toEqual(['k4', 'k1', 'k2']);
    const groups = overviewGroups(kbs);
    expect(groups.pinned.map((k) => k.id)).toEqual(['k4', 'k1']);
    expect(groups.all.map((k) => k.id)).toEqual(['k4', 'k1', 'k2']);
    expect(filterKbs(groups.all, 'work').map((k) => k.id)).toEqual(['k2']);
    expect(filterKbs(groups.all, '手册').map((k) => k.id)).toEqual(['k1']);
    expect(filterKbs(groups.all, '  ').map((k) => k.id)).toEqual(['k4', 'k1', 'k2']);
  });

  it('继续阅读只指向存活的知识库与文档，已删或跨库返回 null', () => {
    const kbs = [kb({ id: 'k1' }), kb({ id: 'k2', deletedAt: 9 })];
    const docs = [
      doc({ id: 'd1', kbId: 'k1' }),
      doc({ id: 'd2', kbId: 'k1', deletedAt: 9 }),
      doc({ id: 'd3', kbId: 'k2' }),
    ];
    const last = { kbId: 'k1', docId: 'd1', updatedAt: 1, scrollTop: 120 };
    expect(continueReadingTarget(last, kbs, docs)?.doc.id).toBe('d1');
    expect(continueReadingTarget(null, kbs, docs)).toBeNull();
    expect(continueReadingTarget({ ...last, docId: 'd2' }, kbs, docs)).toBeNull();
    expect(continueReadingTarget({ ...last, docId: 'missing' }, kbs, docs)).toBeNull();
    expect(continueReadingTarget({ ...last, kbId: 'k2', docId: 'd3' }, kbs, docs)).toBeNull();
    expect(continueReadingTarget({ ...last, kbId: 'missing' }, kbs, docs)).toBeNull();
    expect(continueReadingTarget({ ...last, kbId: 'k1', docId: 'd3' }, kbs, docs)).toBeNull();
  });
});

describe('知识库首页/目录/树搜索', () => {
  it('统计未删文档数、去标记字数与最近更新时间', () => {
    const docs = [
      doc({ id: 'a', title: '标题', content: '# 一级\n**粗体** 文本', updatedAt: 10 }),
      doc({ id: 'b', kbId: 'kb1', content: 'x', updatedAt: 30, deletedAt: 50 }),
      doc({ id: 'c', content: '[链接](https://example.com)', updatedAt: 20 }),
      doc({ id: 'd', kbId: 'kb2', content: '别库', updatedAt: 99 }),
    ];
    const stats = kbStats(docs, 'kb1');
    expect(stats.docCount).toBe(2);
    expect(stats.wordCount).toBeGreaterThan(0);
    expect(stats.updatedAt).toBe(20);
  });

  it('库内搜索保留命中与祖先链，无匹配为空', () => {
    const docs = [
      doc({ id: 'a', parentId: null, title: '手册' }),
      doc({ id: 'b', parentId: 'a', title: '安装指南' }),
      doc({ id: 'c', parentId: 'b', title: '附录' }),
      doc({ id: 'd', parentId: null, title: '其他' }),
    ];
    const hit = searchTree(docs, 'kb1', '指南');
    expect([...hit.matched]).toEqual(['b']);
    expect([...hit.visible].sort()).toEqual(['a', 'b']);
    expect(searchTree(docs, 'kb1', '不存在').visible.size).toBe(0);
    expect(searchTree(docs, 'kb1', '').matched.size).toBe(0);
  });

  it('排序偏好：标题（空标题靠后）、最近更新/创建时间倒序、手动按 sort_order', () => {
    const docs = [
      doc({ id: 'a', title: '乙', sortOrder: 1024, updatedAt: 1, createdAt: 5 }),
      doc({ id: 'b', title: '', sortOrder: 2048, updatedAt: 3, createdAt: 2 }),
      doc({ id: 'c', title: '甲', sortOrder: 3072, updatedAt: 2, createdAt: 9 }),
    ];
    const ids = (key: Parameters<typeof compareDocsBy>[0]) =>
      sortedTree(docs, 'kb1', key).roots.map((n) => n.doc.id);
    expect(ids('manual')).toEqual(['a', 'b', 'c']);
    expect(ids('title')[2]).toBe('b');
    expect(ids('updated')).toEqual(['b', 'c', 'a']);
    expect(ids('created')).toEqual(['c', 'a', 'b']);
  });

  it('非手动排序拖动前固化显示顺序：逐层同级按显示顺序出 sortOrder 补丁，手动返回空', () => {
    const docs = [
      doc({ id: 'a', title: '乙', sortOrder: 1024 }),
      doc({ id: 'b', title: '', sortOrder: 2048 }),
      doc({ id: 'c', title: '甲', sortOrder: 3072 }),
      doc({ id: 'a1', parentId: 'a', title: 'B', sortOrder: 1024 }),
      doc({ id: 'a2', parentId: 'a', title: 'A', sortOrder: 2048 }),
    ];
    expect(displayedOrderPatches(docs, 'kb1', 'manual')).toEqual([]);
    const patches = displayedOrderPatches(docs, 'kb1', 'title');
    const order = (id: string) => patches.find((p) => p.id === id)?.sortOrder;
    // 根级：甲(c) → 乙(a) → 空标题(b)；子级：A(a2) → B(a1)
    expect(order('c')).toBe(1024);
    expect(order('a')).toBe(2048);
    expect(order('b')).toBe(3072);
    expect(order('a2')).toBe(1024);
    expect(order('a1')).toBe(2048);
    // 应用补丁后手动顺序即标题显示顺序
    const after = docs.map((d) => ({ ...d, sortOrder: order(d.id) ?? d.sortOrder }));
    expect(sortedTree(after, 'kb1', 'manual').roots.map((n) => n.doc.id)).toEqual(['c', 'a', 'b']);
  });

  it('目录前序展开，缩进最多 3 级', () => {
    const docs = [
      doc({ id: 'a', sortOrder: 1024 }),
      doc({ id: 'b', parentId: 'a', sortOrder: 1024 }),
      doc({ id: 'c', parentId: 'b', sortOrder: 1024 }),
      doc({ id: 'd', parentId: 'c', sortOrder: 1024 }),
      doc({ id: 'e', parentId: 'd', sortOrder: 1024 }),
    ];
    expect(tocRows(docs, 'kb1').map((r) => `${r.doc.id}:${r.indent}`)).toEqual(['a:0', 'b:1', 'c:2', 'd:3', 'e:3']);
  });

  it('首页目录行默认全展开；折叠父文档隐藏整棵子树且子文档标记 hasChildren', () => {
    const docs = [
      doc({ id: 'a', sortOrder: 1024 }),
      doc({ id: 'b', parentId: 'a', sortOrder: 1024 }),
      doc({ id: 'c', parentId: 'b', sortOrder: 1024 }),
      doc({ id: 'd', parentId: 'a', sortOrder: 2048 }),
      doc({ id: 'e', sortOrder: 2048 }),
    ];
    const all = dirRows(docs, 'kb1', new Set());
    expect(all.map((r) => `${r.doc.id}:${r.indent}:${r.hasChildren ? 'P' : 'L'}`)).toEqual([
      'a:0:P',
      'b:1:P',
      'c:2:L',
      'd:1:L',
      'e:0:L',
    ]);
    const foldedB = dirRows(docs, 'kb1', new Set(['b']));
    expect(foldedB.map((r) => r.doc.id)).toEqual(['a', 'b', 'd', 'e']);
    const foldedA = dirRows(docs, 'kb1', new Set(['a']));
    expect(foldedA.map((r) => r.doc.id)).toEqual(['a', 'e']);
    expect(foldedA[0]!.hasChildren).toBe(true);
  });

  it('总览摘要单遍统计存活文档并选出最近一篇，忽略已删文档且保留空标题', () => {
    const docs = [
      doc({ id: 'a', kbId: 'k1', title: '第一篇', updatedAt: 100, content: '长正文'.repeat(500) }),
      doc({ id: 'b', kbId: 'k1', title: '最近一篇', updatedAt: 200 }),
      doc({ id: 'c', kbId: 'k1', title: '已删新文', updatedAt: 300, deletedAt: 1 }),
      doc({ id: 'd', kbId: 'k1', title: '   ', updatedAt: 200, sortOrder: 512 }),
      doc({ id: 'e', kbId: 'k2', title: '另一个库', updatedAt: 50 }),
    ];
    const map = kbOverviewSummaries(docs);
    expect(map.get('k1')).toEqual({ docCount: 3, updatedAt: 200, latestDocId: 'd', latestTitle: '   ' });
    expect(map.get('k2')).toEqual({ docCount: 1, updatedAt: 50, latestDocId: 'e', latestTitle: '另一个库' });
    expect(map.has('k3')).toBe(false);
  });

  it('卡片相对时间按刚刚/分钟/小时/天/日期分档，并容忍未来时钟偏差', () => {
    const now = new Date(2026, 11, 25, 14, 0, 0).getTime();
    expect(docFreshness(now + 5_000, now)).toEqual({ unit: 'now' });
    expect(docFreshness(now - 59_000, now)).toEqual({ unit: 'now' });
    expect(docFreshness(now - 60_000, now)).toEqual({ unit: 'minute', count: 1 });
    expect(docFreshness(now - 59 * 60_000, now)).toEqual({ unit: 'minute', count: 59 });
    expect(docFreshness(now - 60 * 60_000, now)).toEqual({ unit: 'hour', count: 1 });
    expect(docFreshness(now - 23 * 3_600_000, now)).toEqual({ unit: 'hour', count: 23 });
    expect(docFreshness(now - 86_400_000, now)).toEqual({ unit: 'day', count: 1 });
    expect(docFreshness(now - 6 * 86_400_000, now)).toEqual({ unit: 'day', count: 6 });
    expect(docFreshness(new Date(2026, 11, 17, 9, 5).getTime(), now)).toEqual({ unit: 'date', label: '2026-12-17' });
  });
});