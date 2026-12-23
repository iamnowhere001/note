import { describe, expect, it } from 'vitest';
import { clearLlmCaches, isLlmCacheKey, type LlmCacheStorage } from './llmCache.ts';

function memStorage(initial: Record<string, string>): LlmCacheStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get length() {
      return data.size;
    },
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
  };
}

describe('大模型本机缓存清理：只清批注与解读，不碰卡片和其它偏好（ADR-0032 / ADR-0033）', () => {
  it('识别批注 v2、旧版漫步批注与地图解读三类大模型缓存键；不碰 API Key 与偏好', () => {
    expect(isLlmCacheKey('note.annot.v2.n1.abc')).toBe(true);
    expect(isLlmCacheKey('note.annot.week.v1.2026-03-16.abc')).toBe(true);
    expect(isLlmCacheKey('note.walk.guide.n1.abc')).toBe(true);
    expect(isLlmCacheKey('note.map.ai.xyz')).toBe(true);
    expect(isLlmCacheKey('note.llm.notice.v1')).toBe(false);
    expect(isLlmCacheKey('note.smart.related')).toBe(false);
    expect(isLlmCacheKey('note.llm.apiKey')).toBe(false);
  });

  it('只移除大模型缓存并返回条数；其它键保留（含旧版缓存）', () => {
    const s = memStorage({
      'note.annot.v2.n1.a': '0',
      'note.annot.week.v1.2026-03-16.a': '5',
      'note.walk.guide.n1.a': '1',
      'note.walk.guide.n2.b': '2',
      'note.map.ai.k': '3',
      'note.llm.notice.v1': '1',
      'note.smart.related': 'off',
      'note.llm.apiKey': 'secret',
    });
    expect(clearLlmCaches(s)).toBe(5);
    expect([...s.data.keys()].sort()).toEqual(['note.llm.apiKey', 'note.llm.notice.v1', 'note.smart.related']);
    expect(clearLlmCaches(s)).toBe(0);
    expect(clearLlmCaches(null)).toBe(0);
  });

  it('单条移除失败不中断，剩余条目继续清理', () => {
    const s = memStorage({ 'note.map.ai.a': '1', 'note.map.ai.b': '2' });
    let attempts = 0;
    const flaky: LlmCacheStorage = {
      get length() {
        return s.length;
      },
      key: (index) => s.key(index),
      removeItem: (key) => {
        attempts += 1;
        if (attempts === 1) throw new Error('denied');
        s.removeItem(key);
      },
    };
    expect(clearLlmCaches(flaky)).toBe(1);
    expect(s.data.size).toBe(1);
  });
});