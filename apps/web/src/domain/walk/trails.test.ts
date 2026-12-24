import { describe, expect, it } from 'vitest';
import { WALK_TRAIL_LIMIT, normalizeWalkTrail, readWalkTrails, recordWalkTrail, type WalkStorage } from './trails.ts';

function mem(): WalkStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
}

const base = { endedAt: 1000, mode: 'drift', steps: 2, noteIds: ['a', 'b', 'c'] };

describe('漫步留痕 · 本机最近 10 程', () => {
  it('归一：少于两张笔记或时间非法返回 null；步数缺省取 noteIds-1；标签去重限长', () => {
    expect(normalizeWalkTrail({ ...base, noteIds: ['a'] })).toBeNull();
    expect(normalizeWalkTrail({ ...base, endedAt: 0 })).toBeNull();
    expect(normalizeWalkTrail({ ...base, steps: undefined })?.steps).toBe(2);
    expect(normalizeWalkTrail({ ...base, tags: ['读书', '读书', 'x'.repeat(30)] })?.tags).toEqual(['读书']);
  });

  it('写入后按时间倒序保留，最多 10 程；坏数据被读口丢弃', () => {
    const s = mem();
    for (let i = 1; i <= 12; i += 1) recordWalkTrail({ ...base, endedAt: i * 100 }, s);
    const list = readWalkTrails(s);
    expect(list).toHaveLength(WALK_TRAIL_LIMIT);
    expect(list[0]?.endedAt).toBe(1200);
    expect(list[list.length - 1]?.endedAt).toBe(300);
    s.data.set('note.walk.trails', '{oops');
    expect(readWalkTrails(s)).toEqual([]);
    s.data.set('note.walk.trails', JSON.stringify([base, { endedAt: 1 }, 'x']));
    expect(readWalkTrails(s)).toHaveLength(1);
  });

  it('同一结束时间重复提交只留一条；非法提交不覆盖已有列表', () => {
    const s = mem();
    recordWalkTrail({ ...base, endedAt: 500, tags: ['旧标签'] }, s);
    recordWalkTrail({ ...base, endedAt: 500, tags: ['新标签'] }, s);
    expect(readWalkTrails(s)).toHaveLength(1);
    expect(readWalkTrails(s)[0]?.tags).toEqual(['新标签']);
    recordWalkTrail({ ...base, endedAt: 600, noteIds: [] }, s);
    expect(readWalkTrails(s)).toHaveLength(1);
  });
});