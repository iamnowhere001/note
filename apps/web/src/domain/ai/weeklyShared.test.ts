import { describe, expect, it } from 'vitest';
import type { AnnotationStorage } from './annotationStore.ts';
import {
  byTimeThenId,
  cleanWeeklyKeyword,
  dedupeWeeklyTags,
  looksLikeWeeklySilence,
  sortedCards,
  weeklyCardsHash,
  weeklyEntryAt,
  writeWeeklyCache,
} from './weeklyShared.ts';

function memStorage(
  initial: Record<string, string> = {},
  overrides: Partial<AnnotationStorage> = {},
): AnnotationStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get length() {
      return data.size;
    },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
    ...overrides,
  };
}

describe('周记批注与本周一页共享内核', () => {
  it('按创建时间升序、同时间按 id 排序；sortedCards 不改原数组', () => {
    const cards = [
      { id: 'b', content: 'b', createdAt: 2 },
      { id: 'a', content: 'a', createdAt: 2 },
      { id: 'c', content: 'c', createdAt: 1 },
    ];
    expect([...cards].sort(byTimeThenId).map((c) => c.id)).toEqual(['c', 'a', 'b']);
    const copied = sortedCards(cards);
    expect(copied.map((c) => c.id)).toEqual(['c', 'a', 'b']);
    expect(cards.map((c) => c.id)).toEqual(['b', 'a', 'c']);
  });

  it('内容哈希只随 id / 正文变化，与顺序无关', () => {
    const a = { id: 'n1', content: '一', createdAt: 2 };
    const b = { id: 'n2', content: '二', createdAt: 1 };
    expect(weeklyCardsHash([a, b])).toBe(weeklyCardsHash([b, a]));
    expect(weeklyCardsHash([a, b])).not.toBe(weeklyCardsHash([{ ...a, content: '改' }, b]));
    expect(weeklyCardsHash([a, b])).not.toBe(weeklyCardsHash([{ ...a, id: 'n9' }, b]));
  });

  it('标签去空白、去重并截到上限；空标签忽略', () => {
    expect(dedupeWeeklyTags([' 读书 ', '产品', '读书', '  ', '生活', '多余'], 3)).toEqual(['读书', '产品', '生活']);
    expect(dedupeWeeklyTags([], 5)).toEqual([]);
  });

  it('关键词清洗：去书名号 / 井号 / 标点，空串、非字符串或超长返回 null', () => {
    expect(cleanWeeklyKeyword('#《慢，就是快》', 8)).toBe('慢就是快');
    expect(cleanWeeklyKeyword('  ', 8)).toBeNull();
    expect(cleanWeeklyKeyword(42, 8)).toBeNull();
    expect(cleanWeeklyKeyword('一二三四五六七八九', 8)).toBeNull();
  });

  it('沉默词识别取首个非空行，忽略思考块与句末标点', () => {
    expect(looksLikeWeeklySilence('无')).toBe(true);
    expect(looksLikeWeeklySilence('  NONE。 ')).toBe(true);
    expect(looksLikeWeeklySilence('none')).toBe(true);
    expect(looksLikeWeeklySilence('没有')).toBe(true);
    expect(looksLikeWeeklySilence('没有更多内容')).toBe(false);
    expect(looksLikeWeeklySilence('')).toBe(false);
  });

  it('缓存条目时间读取容忍坏 JSON、非对象与非法 at', () => {
    const storage = memStorage({ ok: JSON.stringify({ at: 12 }), bad: 'not-json', nil: 'null', nan: JSON.stringify({ at: 'x' }) });
    expect(weeklyEntryAt(storage, 'ok')).toBe(12);
    expect(weeklyEntryAt(storage, 'bad')).toBe(0);
    expect(weeklyEntryAt(storage, 'missing')).toBe(0);
    expect(weeklyEntryAt(storage, 'nil')).toBe(0);
    expect(weeklyEntryAt(storage, 'nan')).toBe(0);
  });

  it('写入：同周旧快照立即作废，超上限按 at 淘汰最旧，不碰其它前缀', () => {
    const storage = memStorage({
      'other.x': '1',
      'ns.2026-12-14.old1': JSON.stringify({ at: 1 }),
      'ns.2026-12-14.old2': JSON.stringify({ at: 2 }),
      'ns.2026-12-21.stale': JSON.stringify({ at: 9 }),
    });
    writeWeeklyCache(storage, {
      key: 'ns.2026-12-21.new',
      prefix: 'ns.',
      ownPrefix: 'ns.2026-12-21.',
      max: 2,
      value: { v: 1 },
    });
    expect(storage.data.has('ns.2026-12-21.stale')).toBe(false);
    expect(storage.data.has('ns.2026-12-14.old1')).toBe(false);
    expect(storage.data.has('ns.2026-12-14.old2')).toBe(true);
    expect(storage.data.get('ns.2026-12-21.new')).toBe(JSON.stringify({ v: 1 }));
    expect(storage.data.get('other.x')).toBe('1');
  });

  it('存储不可用、没有 setItem 或写入抛错时不抛出', () => {
    expect(() => writeWeeklyCache(null, { key: 'k', prefix: 'p.', ownPrefix: 'p.w.', max: 2, value: {} })).not.toThrow();
    const readOnly = memStorage({}, { setItem: undefined });
    expect(() => writeWeeklyCache(readOnly, { key: 'k', prefix: 'p.', ownPrefix: 'p.w.', max: 2, value: {} })).not.toThrow();
    const throwing = memStorage(
      {},
      {
        setItem: () => {
          throw new Error('quota');
        },
      },
    );
    expect(() => writeWeeklyCache(throwing, { key: 'k', prefix: 'p.', ownPrefix: 'p.w.', max: 2, value: {} })).not.toThrow();
  });
});
