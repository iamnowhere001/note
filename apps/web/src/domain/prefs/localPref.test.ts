import { describe, expect, it, vi } from 'vitest';
import {
  createLocalFlag,
  createLocalJsonPref,
  createPrefChannel,
  defaultPrefStorage,
  type PrefStorage,
} from './localPref.ts';

function memStorage(initial: Record<string, string> = {}): PrefStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

const broken: PrefStorage = {
  getItem: () => {
    throw new Error('denied');
  },
  setItem: () => {
    throw new Error('denied');
  },
};

describe('本地偏好存储内核：开关工厂', () => {
  it('默认关闭：只有 on 才算开，坏值与缺省回退关闭，写入 on/off', () => {
    const s = memStorage();
    const flag = createLocalFlag('note.test.flag', false);
    expect(flag.read(s)).toBe(false);
    flag.write(true, s);
    expect(s.data.get('note.test.flag')).toBe('on');
    expect(flag.read(s)).toBe(true);
    flag.write(false, s);
    expect(s.data.get('note.test.flag')).toBe('off');
    expect(flag.read(s)).toBe(false);
    expect(flag.read(memStorage({ 'note.test.flag': 'whatever' }))).toBe(false);
  });

  it('默认开启：只有 off 才算关，坏值回退开启；存储异常读写不抛', () => {
    const s = memStorage({ 'note.test.flag': 'whatever' });
    const flag = createLocalFlag('note.test.flag', true);
    expect(flag.read(memStorage())).toBe(true);
    expect(flag.read(s)).toBe(true);
    flag.write(false, s);
    expect(s.data.get('note.test.flag')).toBe('off');
    expect(flag.read(s)).toBe(false);
    expect(flag.read(broken)).toBe(true);
    expect(() => flag.write(false, broken)).not.toThrow();
  });
});

describe('本地偏好存储内核：共享通知频道', () => {
  it('同频道多个开关写入都会通知，取消订阅后不再收到', () => {
    const channel = createPrefChannel();
    const a = createLocalFlag('note.test.a', true, channel);
    const b = createLocalFlag('note.test.b', true, channel);
    const s = memStorage();
    const listener = vi.fn();
    const off = channel.subscribe(listener);
    a.write(false, s);
    b.write(false, s);
    expect(listener).toHaveBeenCalledTimes(2);
    off();
    a.write(true, s);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe('本地偏好存储内核：JSON 偏好工厂', () => {
  const normalize = (raw: unknown): { sort: string; n: number } => {
    const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    return { sort: obj.sort === 'time' ? 'time' : 'relevance', n: typeof obj.n === 'number' ? obj.n : 0 };
  };
  const pref = createLocalJsonPref('note.test.json', normalize, () => normalize(null));

  it('缺省、坏 JSON、非对象与存储异常回退默认值；每次回退都是新对象', () => {
    expect(pref.read(memStorage())).toEqual({ sort: 'relevance', n: 0 });
    const bad = memStorage({ 'note.test.json': '{not json' });
    const first = pref.read(bad);
    expect(first).toEqual({ sort: 'relevance', n: 0 });
    expect(pref.read(bad)).not.toBe(first);
    expect(pref.read(memStorage({ 'note.test.json': 'null' }))).toEqual({ sort: 'relevance', n: 0 });
    expect(pref.read(broken)).toEqual({ sort: 'relevance', n: 0 });
    expect(pref.read(null)).toEqual({ sort: 'relevance', n: 0 });
  });

  it('写入前归一化并序列化；写入异常不抛，无 storage 时静默跳过', () => {
    const s = memStorage();
    pref.write({ sort: 'time', n: 3.5 }, s);
    expect(s.data.get('note.test.json')).toBe('{"sort":"time","n":3.5}');
    expect(pref.read(s)).toEqual({ sort: 'time', n: 3.5 });
    pref.write({ sort: 'weird', n: Number.NaN }, s);
    expect(pref.read(s)).toEqual({ sort: 'relevance', n: 0 });
    expect(() => pref.write({ sort: 'time', n: 1 }, broken)).not.toThrow();
    expect(() => pref.write({ sort: 'time', n: 1 }, null)).not.toThrow();
  });

  it('defaultPrefStorage 不可用或缺失时安全返回 null 或可用存储', () => {
    expect(() => defaultPrefStorage()).not.toThrow();
    const storage = defaultPrefStorage();
    expect(storage === null || typeof storage.getItem === 'function').toBe(true);
  });
});