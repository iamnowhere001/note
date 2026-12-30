import { describe, expect, it } from 'vitest';
import {
  NAV_GROUPS_KEY,
  NAV_GROUP_IDS,
  defaultNavGroups,
  loadNavGroups,
  navGroupOf,
  parseNavGroups,
  saveNavGroups,
  toggleNavGroup,
} from './navGroups.ts';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

describe('侧栏四组（记录 / 回看 / 书写 / 思考）', () => {
  it('四组顺序固定为 记录 → 回看 → 书写 → 思考，默认全部展开', () => {
    expect(NAV_GROUP_IDS).toEqual(['record', 'recall', 'write', 'think']);
    expect(defaultNavGroups()).toEqual({ record: true, recall: true, write: true, think: true });
  });

  it('当前页归属组：全部笔记 / 标签 / 主题 / 回收站归记录，五个回看路由归回看，知识库归书写，思维工具归思考', () => {
    for (const view of ['all', 'tag', 'topic', 'trash']) expect(navGroupOf(view)).toBe('record');
    for (const view of ['review', 'weekly', 'random', 'map', 'stats']) expect(navGroupOf(view)).toBe('recall');
    expect(navGroupOf('docs')).toBe('write');
    expect(navGroupOf('learn')).toBe('think');
  });

  it('四组之外的页面不归属任何组（不误亮折叠金点）', () => {
    for (const view of ['settings', 'conflicts', 'capsules', 'onthisday', 'unknown']) {
      expect(navGroupOf(view)).toBeNull();
    }
  });

  it('折叠状态持久化到本机：写入后可读回，只翻转被点的那一组', () => {
    const storage = memoryStorage();
    const next = toggleNavGroup(defaultNavGroups(), 'recall');
    expect(next).toEqual({ record: true, recall: false, write: true, think: true });
    saveNavGroups(next, storage);
    expect(storage.data.get(NAV_GROUPS_KEY)).toBe('{"record":true,"recall":false,"write":true,"think":true}');
    expect(loadNavGroups(storage)).toEqual(next);
  });

  it('缺省、损坏或非布尔值按展开兜底，不让侧栏整块消失', () => {
    expect(parseNavGroups(null)).toEqual(defaultNavGroups());
    expect(parseNavGroups('not json')).toEqual(defaultNavGroups());
    expect(parseNavGroups('[]')).toEqual(defaultNavGroups());
    expect(parseNavGroups('{"recall":false,"write":"no"}')).toEqual({
      record: true,
      recall: false,
      write: true,
      think: true,
    });
    expect(loadNavGroups(null)).toEqual(defaultNavGroups());
  });

  it('存储抛错时读写静默兜底', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(loadNavGroups(broken)).toEqual(defaultNavGroups());
    expect(() => saveNavGroups(defaultNavGroups(), broken)).not.toThrow();
  });
});
