import { describe, expect, it } from 'vitest';
import { mergeAttachments, threeWayMerge } from './merge.ts';
import { clampCreatedAt } from './time.ts';
import { selectDailyReview } from './review.ts';
import { graphemeLength } from './text.ts';
import { uuidv7 } from './uuid.ts';

describe('threeWayMerge（行级 diff3）', () => {
  it('只有远端改动 → 取远端', () => {
    expect(threeWayMerge('a\nb\n', 'a\nB\n', 'a\nb\n')).toEqual({ ok: true, text: 'a\nB\n' });
  });

  it('双方改不同行 → 自动合并', () => {
    const base = '第一行\n第二行\n第三行\n第四行\n第五行\n';
    const remote = '第一行\n第二行\n第三行\n第四行（Web）\n第五行\n';
    const local = '第一行（Mac）\n第二行\n第三行\n第四行\n第五行\n';
    expect(threeWayMerge(base, remote, local)).toEqual({
      ok: true,
      text: '第一行（Mac）\n第二行\n第三行\n第四行（Web）\n第五行\n',
    });
  });

  it('双方改同一行且不同 → 冲突', () => {
    expect(threeWayMerge('a\nb\nc\n', 'a\nX\nc\n', 'a\nY\nc\n')).toEqual({ ok: false });
  });

  it('双方做了相同改动 → 不冲突', () => {
    expect(threeWayMerge('a\nb\nc\n', 'a\nX\nc\n', 'a\nX\nc\n')).toEqual({ ok: true, text: 'a\nX\nc\n' });
  });

  it('同一位置追加不同内容 → 冲突；相同内容 → 合并', () => {
    expect(threeWayMerge('a\nb\n', 'a\nb\nR\n', 'a\nb\nL\n')).toEqual({ ok: false });
    expect(threeWayMerge('a\nb\n', 'a\nb\nX\n', 'a\nb\nX\n')).toEqual({ ok: true, text: 'a\nb\nX\n' });
  });

  it('一方在中间插入，另一方改别的行 → 合并', () => {
    const base = '1\n2\n3\n4\n';
    const remote = '1\n2\n2.5\n3\n4\n';
    const local = '1\n2\n3\n4.5\n';
    expect(threeWayMerge(base, remote, local)).toEqual({ ok: true, text: '1\n2\n2.5\n3\n4.5\n' });
  });

  it('无尾随换行的单行文本也能正确处理', () => {
    expect(threeWayMerge('hello world', 'hello web', 'hello world')).toEqual({ ok: true, text: 'hello web' });
  });
});

describe('附件集合三方合并', () => {
  it('远端骨架 + 本地新增追加', () => {
    expect(mergeAttachments(['a'], ['a', 'r'], ['a', 'l'])).toEqual({ ok: true, ids: ['a', 'r', 'l'] });
  });

  it('双方各自移除同一张 → 移除；一方移除另一方未动 → 保留（并集优先）', () => {
    expect(mergeAttachments(['a', 'b'], ['a'], ['a'])).toEqual({ ok: true, ids: ['a'] });
    expect(mergeAttachments(['a', 'b'], ['b'], ['a', 'b'])).toEqual({ ok: true, ids: ['b', 'a'] });
    expect(mergeAttachments(['a', 'b'], ['a', 'b'], ['b'])).toEqual({ ok: true, ids: ['a', 'b'] });
    expect(mergeAttachments(['a', 'b'], ['a'], ['b'])).toEqual({ ok: true, ids: ['a', 'b'] });
  });

  it('远端新增与本地新增都保留且不重复', () => {
    expect(mergeAttachments([], ['r'], ['l', 'r'])).toEqual({ ok: true, ids: ['r', 'l'] });
  });

  it('合并后超过 9 张 → 不自动合并', () => {
    const nine = Array.from({ length: 9 }, (_, i) => `x${i}`);
    expect(mergeAttachments([], nine, ['extra'])).toEqual({ ok: false, reason: 'too_many' });
  });
});

describe('时钟夹紧与其它核心规则', () => {
  it('未来时间被夹到接收时间 + 5 分钟，过去时间保留', () => {
    const now = 1_766_100_000_000;
    expect(clampCreatedAt(now + 60 * 60 * 1000, now)).toBe(now + 5 * 60 * 1000);
    expect(clampCreatedAt(now - 1000, now)).toBe(now - 1000);
    expect(clampCreatedAt(Number.NaN, now)).toBe(now);
  });

  it('每日回顾是确定性的：同输入同输出、排除过新卡片与超出数量', () => {
    const now = 1_766_100_000_000;
    const day = 86_400_000;
    const candidates = Array.from({ length: 50 }, (_, i) => ({
      id: `id-${i}`,
      createdAt: now - (i + 1) * day,
    }));
    const opts = { now, minAgeDays: 7, count: 5, userId: 'local', salt: 0, date: '2026-12-19' };
    const a = selectDailyReview(candidates, opts);
    const b = selectDailyReview(candidates, opts);
    expect(a).toEqual(b);
    expect(a).toHaveLength(5);
    const cutoff = now - 7 * day;
    for (const id of a) {
      const c = candidates.find((x) => x.id === id);
      expect(c && c.createdAt <= cutoff).toBe(true);
    }
    expect(selectDailyReview(candidates.slice(0, 3), opts)).toEqual([]);
  });

  it('字素计数：emoji 与组合字符按 1 计', () => {
    expect(graphemeLength('ab')).toBe(2);
    expect(graphemeLength('👨‍👩‍👧‍👦')).toBe(1);
    expect(graphemeLength('e\u0301')).toBe(1);
    expect(graphemeLength('你好')).toBe(2);
  });

  it('uuidv7 版本与变体位正确、时间前缀有序', () => {
    const t = 1_766_100_000_000;
    const a = uuidv7(t);
    const b = uuidv7(t + 1);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a < b).toBe(true);
    expect(uuidv7(t)).not.toBe(a);
  });
});
