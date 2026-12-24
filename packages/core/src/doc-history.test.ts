import { describe, expect, it } from 'vitest';
import { appendDocHistory, DOC_HISTORY_LIMIT, type DocHistoryEntry } from './doc-history.ts';

const T = 1_700_000_000_000;

describe('本机文档历史纯规则（appendDocHistory）', () => {
  it('空列表写入第一条；相同标题与内容不新增', () => {
    const first = appendDocHistory([], { docId: 'd1', title: '标题', content: '正文', savedAt: T });
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ id: -1, title: '标题', content: '正文', savedAt: T, name: null });
    const same = appendDocHistory(first, { docId: 'd1', title: '标题', content: '正文', savedAt: T + 5 });
    expect(same).toEqual(first);
    expect(same).not.toBe(first);
  });

  it('60s 内覆盖最近一条并保留名称；超过 60s 新增并回填临时 id', () => {
    const first = appendDocHistory([], { docId: 'd1', title: '标题', content: 'v1', savedAt: T, name: '已命名' });
    const merged = appendDocHistory(first, { docId: 'd1', title: '标题', content: 'v2', savedAt: T + 59_999 });
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ id: -1, content: 'v2', savedAt: T + 59_999, name: '已命名' });
    const next = appendDocHistory(merged, { docId: 'd1', title: '标题', content: 'v3', savedAt: T + 119_999 });
    expect(next.map((e) => e.content)).toEqual(['v3', 'v2']);
    expect(next[0]?.id).toBe(-2);
    expect(first[0]?.content).toBe('v1');
  });

  it('forceNew 立即新增强制快照（恢复旧版本时不被 60s 合并覆盖）', () => {
    const first = appendDocHistory([], { docId: 'd1', title: '标题', content: 'v2', savedAt: T });
    const restored = appendDocHistory(first, { docId: 'd1', title: '标题', content: 'v1', savedAt: T + 1_000, forceNew: true });
    expect(restored.map((e) => e.content)).toEqual(['v1', 'v2']);
    expect(restored[0]?.savedAt).toBe(T + 1_000);
  });

  it('时间倒退按新增处理；支持调用方指定持久层自增 id', () => {
    const first = appendDocHistory([], { docId: 'd1', title: '标题', content: 'v1', savedAt: T, id: 42 });
    expect(first[0]?.id).toBe(42);
    const older = appendDocHistory(first, { docId: 'd1', title: '标题', content: 'v0', savedAt: T - 1, id: 43 });
    expect(older.map((e) => e.id)).toEqual([43, 42]);
  });

  it('超过 30 条丢最旧并对第 10 条以前每 10 条留 1', () => {
    let list: DocHistoryEntry[] = [];
    for (let i = 0; i < 35; i += 1) {
      list = appendDocHistory(list, { docId: 'd1', title: '标题', content: `v${i}`, savedAt: T + i * 61_000 });
    }
    expect(list.length).toBeLessThanOrEqual(DOC_HISTORY_LIMIT);
    expect(list[0]?.content).toBe('v34');
    expect(list.some((e) => e.content === 'v0')).toBe(false);
    expect(list.some((e) => e.name !== null)).toBe(false);
  });

  it('单篇超过 2MB 丢最旧直到不超限，并正确计算多字节/代理对字节数', () => {
    const big = 'a'.repeat(700_000);
    let list: DocHistoryEntry[] = [];
    for (let i = 0; i < 4; i += 1) {
      list = appendDocHistory(list, { docId: 'd1', title: '标题😀', content: `${big}${i}`, savedAt: T + i * 61_000 });
    }
    expect(list.length).toBeLessThanOrEqual(2);
    expect(list[0]?.content.endsWith('3')).toBe(true);
    expect(list.every((e) => e.content.length > 0)).toBe(true);
  });

  it('中文与两字节/三字节字符进入字节统计', () => {
    // 每条含中文与代理对，触发字节上限而非条数上限
    const text = '中'.repeat(200_000);
    let list: DocHistoryEntry[] = [];
    for (let i = 0; i < 4; i += 1) {
      list = appendDocHistory(list, { docId: 'd1', title: '标题', content: `${text}${i}`, savedAt: T + i * 61_000 });
    }
    expect(list.length).toBe(3);
    expect(list[0]?.content.endsWith('3')).toBe(true);
  });
});
