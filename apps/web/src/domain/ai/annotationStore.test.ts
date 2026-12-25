import { describe, expect, it } from 'vitest';
import {
  buildAnnotationLine,
  markAnnotationNotice,
  readAnnotationEntry,
  readAnnotationNotice,
  writeAnnotationEntry,
  type AnnotationStorage,
} from './annotationStore.ts';

function memStorage(initial: Record<string, string> = {}): AnnotationStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get length() {
      return data.size;
    },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const anyQuestion = (value: unknown): string | null =>
  typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;

describe('批注共享存储工具', () => {
  it('读取条目：坏 JSON / 校验失败返回 null，模型名去空白并按 40 字截断', () => {
    expect(readAnnotationEntry(memStorage({ k: '{bad' }), 'k', anyQuestion)).toBeNull();
    expect(readAnnotationEntry(memStorage({ k: JSON.stringify({ text: 3 }) }), 'k', anyQuestion)).toBeNull();
    const line = readAnnotationEntry(
      memStorage({ k: JSON.stringify({ text: '一句问句？', model: `  ${'m'.repeat(60)}  `, at: 7 }) }),
      'k',
      anyQuestion,
    );
    expect(line).toEqual({ text: '一句问句？', model: 'm'.repeat(40), at: 7 });
  });

  it('写入条目：同槽位旧哈希立即清理，全局按 at 淘汰最旧且保留当前项', () => {
    const storage = memStorage({
      'ns.a.old': JSON.stringify({ text: '旧？', at: 1 }),
      'ns.b.1': JSON.stringify({ text: '二？', at: 2 }),
      'ns.c.1': JSON.stringify({ text: '三？', at: 3 }),
      'ns.d.1': JSON.stringify({ text: '四？', at: 4 }),
      'other.key': 'keep',
    });
    const line = buildAnnotationLine({ text: '新问句？', model: ' m ', at: 9 }, anyQuestion);
    expect(line).toEqual({ text: '新问句？', model: 'm', at: 9 });
    const saved = writeAnnotationEntry(
      storage,
      { key: 'ns.a.new', ownPrefixes: ['ns.a.'], namespacePrefix: 'ns.', max: 3 },
      line!,
    );
    expect(saved).toEqual(line);
    expect(storage.data.has('ns.a.old')).toBe(false);
    expect(storage.data.has('ns.b.1')).toBe(false);
    expect(storage.data.has('ns.c.1')).toBe(true);
    expect(storage.data.has('ns.d.1')).toBe(true);
    expect(storage.data.has('ns.a.new')).toBe(true);
    expect(storage.data.get('other.key')).toBe('keep');
  });

  it('写入条目：非法正文返回 null，存储不可写仍返回本次结果', () => {
    expect(buildAnnotationLine({ text: '   ', at: 1 }, anyQuestion)).toBeNull();
    const line = { text: '问？', at: 5 };
    expect(writeAnnotationEntry(null, { key: 'ns.k', namespacePrefix: 'ns.', ownPrefixes: ['ns.'], max: 3 }, line)).toEqual(line);
  });

  it('首次发送提示标记：读写异常不抛出', () => {
    const healthy = memStorage();
    expect(readAnnotationNotice(healthy, 'notice')).toBe(false);
    markAnnotationNotice(healthy, 'notice');
    expect(readAnnotationNotice(healthy, 'notice')).toBe(true);
    const broken: AnnotationStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(readAnnotationNotice(broken, 'notice')).toBe(false);
    expect(() => markAnnotationNotice(broken, 'notice')).not.toThrow();
  });
});
