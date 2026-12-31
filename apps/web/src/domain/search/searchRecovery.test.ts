import { describe, expect, it } from 'vitest';
import {
  pickSearchOldNote,
  searchFallbackTags,
  searchFallbackTopics,
  searchOldNotePool,
  searchRecovery,
} from './searchRecovery.ts';

describe('搜索零结果恢复选项（searchRecovery）', () => {
  it('纯文字：没有可去掉的筛选条件，写一张沿用原文字', () => {
    expect(searchRecovery('睡眠质量')).toEqual({ relaxQuery: null, writeText: '睡眠质量' });
  });

  it('关键词 + 筛选条件：放宽为只搜关键词，写一张不带语法片段', () => {
    expect(searchRecovery('睡眠 has:image')).toEqual({ relaxQuery: '睡眠', writeText: '睡眠' });
    expect(searchRecovery('读书 is:pinned after:2026-01-01')).toEqual({ relaxQuery: '读书', writeText: '读书' });
  });

  it('只有筛选条件：既不能放宽也不能写，交给清空', () => {
    expect(searchRecovery('has:image')).toEqual({ relaxQuery: null, writeText: null });
    expect(searchRecovery('is:pinned before:2026-02-01')).toEqual({ relaxQuery: null, writeText: null });
  });

  it('只有标签：写一张保留这个标签，但不提供只留关键词的放宽', () => {
    expect(searchRecovery('#不存在的标签')).toEqual({ relaxQuery: null, writeText: '#不存在的标签' });
  });

  it('标签 + 关键词：放宽去掉标签只留关键词，写一张保留两者', () => {
    expect(searchRecovery('#读书 卡片笔记')).toEqual({ relaxQuery: '卡片笔记', writeText: '#读书 卡片笔记' });
  });

  it('多余空白折叠成一个空格；日期筛选写法不对也不当成关键词', () => {
    expect(searchRecovery('  卡片   笔记  ')).toEqual({ relaxQuery: null, writeText: '卡片 笔记' });
    expect(searchRecovery('卡片 after:不是日期')).toEqual({ relaxQuery: null, writeText: '卡片' });
  });

  it('空查询没有任何恢复选项', () => {
    expect(searchRecovery('   ')).toEqual({ relaxQuery: null, writeText: null });
  });
});

function mk(
  id: string,
  content: string,
  opts: { createdAt?: number; pinned?: boolean; deletedAt?: number | null; attachmentIds?: string[] } = {},
) {
  return {
    id,
    content,
    createdAt: opts.createdAt ?? new Date(2026, 11, 20, 10, 0).getTime(),
    pinned: opts.pinned ?? false,
    deletedAt: opts.deletedAt ?? null,
    conflictOf: null,
    attachmentIds: opts.attachmentIds ?? [],
  };
}

const DAY = 24 * 60 * 60 * 1000;
const BASE = new Date(2026, 11, 20, 10, 0).getTime();

describe('搜索零结果「翻一张旧笺」候选池（searchOldNotePool）', () => {
  const notes = [
    mk('a', '#读书 卡片笔记写作法', { createdAt: BASE }),
    mk('b', '#思考 今天的想法', { createdAt: BASE - 10 * DAY, pinned: true }),
    mk('c', '#读书 有图的一张', { createdAt: BASE - 40 * DAY, attachmentIds: ['img-1'] }),
    mk('d', '#读书 已删除的一张', { createdAt: BASE - 5 * DAY, deletedAt: BASE - DAY }),
  ];

  it('关键词本身不参与过滤：零结果时仍能翻到池里的卡；已删除不入选', () => {
    expect(searchOldNotePool(notes, '完全不存在xyz').map((n) => n.id)).toEqual(['a', 'b', 'c']);
  });

  it('标签约束：只留该标签下的未删除卡', () => {
    expect(searchOldNotePool(notes, '#读书 完全不存在').map((n) => n.id)).toEqual(['a', 'c']);
  });

  it('有图 / 置顶约束按既有搜索口径过滤', () => {
    expect(searchOldNotePool(notes, '完全不存在 has:image').map((n) => n.id)).toEqual(['c']);
    expect(searchOldNotePool(notes, '完全不存在 is:pinned').map((n) => n.id)).toEqual(['b']);
  });

  it('时间约束：after / before 与搜索一致（含边界日）', () => {
    expect(searchOldNotePool(notes, '完全不存在 after:2026-12-15').map((n) => n.id)).toEqual(['a']);
    expect(searchOldNotePool(notes, '完全不存在 before:2026-12-15').map((n) => n.id)).toEqual(['b', 'c']);
  });

  it('约束叠加后为空：返回空池', () => {
    expect(searchOldNotePool(notes, '#读书 has:image is:pinned')).toEqual([]);
    expect(searchOldNotePool([], '')).toEqual([]);
  });
});

describe('旧笺确定性抽取（pickSearchOldNote）', () => {
  const pool = [mk('a', 'A'), mk('b', 'B'), mk('c', 'C')];

  it('同查询同盐值必得同一张；盐值 0..n-1 轮遍全池；负数循环', () => {
    const first = pickSearchOldNote(pool, '不存在', 0);
    expect(first).not.toBeNull();
    expect(pickSearchOldNote(pool, '不存在', 0)?.id).toBe(first?.id);
    const ids = [0, 1, 2].map((s) => pickSearchOldNote(pool, '不存在', s)?.id);
    expect(new Set(ids)).toEqual(new Set(['a', 'b', 'c']));
    expect(pickSearchOldNote(pool, '不存在', 3)?.id).toBe(ids[0]);
    expect(pickSearchOldNote(pool, '不存在', -1)?.id).toBe(ids[2]);
  });

  it('空池返回 null；不同查询可以给出不同顺序', () => {
    expect(pickSearchOldNote([], '不存在', 0)).toBeNull();
    const orders = new Set(
      ['q1', 'q2', 'q3', 'q4', 'q5'].map((q) => pool.map((_, i) => pickSearchOldNote(pool, q, i)?.id).join('')),
    );
    expect(orders.size).toBeGreaterThan(1);
  });
});

describe('从标签 / 主题里找（searchFallbackTags / searchFallbackTopics）', () => {
  it('标签按笔记数倒序、同数按名称，忽略 0 计数并截断', () => {
    const tags = [
      { key: 'b', name: '产品', count: 2 },
      { key: 'a', name: '读书', count: 2 },
      { key: 'c', name: '生活', count: 5 },
      { key: 'z', name: '空标签', count: 0 },
    ];
    expect(searchFallbackTags(tags, 2).map((t) => t.name)).toEqual(['生活', '产品']);
    expect(searchFallbackTags(tags).map((t) => t.name)).toEqual(['生活', '产品', '读书']);
    expect(searchFallbackTags(tags, 0)).toEqual([]);
  });

  it('主题沿用保存顺序截断', () => {
    const topics = [1, 2, 3, 4, 5].map((i) => ({ id: `t${i}`, name: `主题${i}`, query: `#t${i}`, createdAt: i }));
    expect(searchFallbackTopics(topics, 2).map((t) => t.id)).toEqual(['t1', 't2']);
    expect(searchFallbackTopics(topics).map((t) => t.id)).toEqual(['t1', 't2', 't3', 't4']);
    expect(searchFallbackTopics([], 4)).toEqual([]);
  });
});
