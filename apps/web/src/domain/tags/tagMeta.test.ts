import { describe, expect, it } from 'vitest';
import { DOC_ICONS } from '@note/core';
import {
  clearTagOrder,
  migrateTagMeta,
  normalizeTagIcon,
  readTagMeta,
  removeTagMeta,
  setTagIcon,
  setTagOrders,
  setTagPinned,
  TAG_ICON_PRESETS,
  TAG_META_SETTING_KEY,
  writeTagMeta,
} from './tagMeta.ts';

describe('标签元数据（置顶 / 图标）', () => {
  it('从 settings.value.tagMeta 读取，键按规范化 key，损坏条目静默忽略', () => {
    const meta = readTagMeta({
      tagMeta: {
        Inbox: { pinned: true, icon: '📥' },
        '读书/认知': { pinned: 'yes', icon: '   ' },
        bad: { pinned: false, icon: 'a b' },
        ok: { icon: '★', extra: 1 },
      },
      other: 1,
    });
    expect(meta).toEqual({ inbox: { pinned: true, icon: '📥' }, ok: { icon: '★' } });
    expect(readTagMeta(undefined)).toEqual({});
    expect(readTagMeta({ tagMeta: 'oops' })).toEqual({});
    expect(readTagMeta({ tagMeta: [1, 2] })).toEqual({});
  });

  it('图标预设与知识库/文档共用同一份白名单，全部合法且互不重复', () => {
    expect(TAG_ICON_PRESETS).toBe(DOC_ICONS);
    expect(TAG_ICON_PRESETS).toHaveLength(48);
    expect(new Set(TAG_ICON_PRESETS).size).toBe(TAG_ICON_PRESETS.length);
    for (const preset of TAG_ICON_PRESETS) expect(normalizeTagIcon(preset)).toBe(preset);
  });

  it('图标只接受 1–2 个字素，且不含空白与 #', () => {
    expect(normalizeTagIcon(' 📌 ')).toBe('📌');
    expect(normalizeTagIcon('👨‍👩‍👧')).toBe('👨‍👩‍👧');
    expect(normalizeTagIcon('')).toBeNull();
    expect(normalizeTagIcon('   ')).toBeNull();
    expect(normalizeTagIcon('#')).toBeNull();
    expect(normalizeTagIcon('a b')).toBeNull();
    expect(normalizeTagIcon('一二三')).toBeNull();
  });

  it('写回 settings.value 时保留其它键，空元数据删除 tagMeta 键', () => {
    const next = writeTagMeta({ theme: 'dark', tagMeta: { old: { pinned: true } } }, {
      inbox: { pinned: true },
      work: { icon: '💼' },
    });
    expect(next.theme).toBe('dark');
    expect(next[TAG_META_SETTING_KEY]).toEqual({ inbox: { pinned: true }, work: { icon: '💼' } });
    const cleared = writeTagMeta(next, {});
    expect('tagMeta' in cleared).toBe(false);
    expect(cleared.theme).toBe('dark');
    expect(writeTagMeta(null, {})).toEqual({});
  });

  it('置顶与图标可独立切换与清除，不改动原对象', () => {
    const base = { inbox: { pinned: true, icon: '📥' } };
    expect(setTagPinned(base, 'Inbox', false)).toEqual({ inbox: { icon: '📥' } });
    expect(setTagPinned(base, '新标签', true)).toEqual({ inbox: { pinned: true, icon: '📥' }, 新标签: { pinned: true } });
    expect(setTagIcon(base, 'INBOX', null)).toEqual({ inbox: { pinned: true } });
    expect(setTagIcon({}, 'a/b', '★')).toEqual({ 'a/b': { icon: '★' } });
    expect(base).toEqual({ inbox: { pinned: true, icon: '📥' } });
    expect(setTagIcon({}, 'a/b', 'bad icon')).toEqual({});
  });

  it('改名精确迁移键：目标已有元数据时保留目标，否则承接源', () => {
    const meta = { a: { pinned: true, icon: '⭐' }, b: { icon: '💡' } };
    expect(migrateTagMeta(meta, 'a', 'b', false)).toEqual({ b: { icon: '💡' } });
    expect(migrateTagMeta(meta, 'a', 'c', false)).toEqual({ b: { icon: '💡' }, c: { pinned: true, icon: '⭐' } });
    expect(migrateTagMeta(meta, 'a', 'a', false)).toEqual(meta);
  });

  it('移动按子树前缀迁移；删除按自身或子树移除', () => {
    const meta = { a: { pinned: true }, 'a/b': { icon: '📚' }, 'ab': { icon: 'x' } };
    expect(migrateTagMeta(meta, 'a', 'x/a', true)).toEqual({
      ab: { icon: 'x' },
      'x/a': { pinned: true },
      'x/a/b': { icon: '📚' },
    });
    expect(removeTagMeta(meta, 'a', false)).toEqual({ 'a/b': { icon: '📚' }, ab: { icon: 'x' } });
    expect(removeTagMeta(meta, 'a', true)).toEqual({ ab: { icon: 'x' } });
  });

  it('自定义顺序 order 只接受非负整数，读写保留其它元数据，空条目剔除', () => {
    const meta = readTagMeta({
      tagMeta: {
        Inbox: { order: 2, icon: '📥' },
        bad1: { order: -1 },
        bad2: { order: 1.5 },
        bad3: { order: '1' },
        zero: { order: 0 },
      },
    });
    expect(meta).toEqual({ inbox: { order: 2, icon: '📥' }, zero: { order: 0 } });
    expect(writeTagMeta({ other: 1 }, meta)).toEqual({
      other: 1,
      tagMeta: { inbox: { order: 2, icon: '📥' }, zero: { order: 0 } },
    });
  });

  it('setTagOrders 按同级序号重写并清除未列出的 order；clearTagOrder 只保留置顶与图标', () => {
    const base = { a: { pinned: true, icon: '⭐', order: 5 }, b: { order: 1 }, c: { icon: '💡' } };
    expect(setTagOrders(base, { b: 0, c: 1, bad: -2 })).toEqual({
      a: { pinned: true, icon: '⭐' },
      b: { order: 0 },
      c: { icon: '💡', order: 1 },
    });
    expect(clearTagOrder(base)).toEqual({ a: { pinned: true, icon: '⭐' }, c: { icon: '💡' } });
    expect(setTagPinned({ a: { order: 3 } }, 'a', false)).toEqual({ a: { order: 3 } });
    expect(setTagIcon({ a: { order: 3 } }, 'a', null)).toEqual({ a: { order: 3 } });
    expect(migrateTagMeta({ a: { order: 1 } }, 'a', 'x', false)).toEqual({ x: { order: 1 } });
    expect(removeTagMeta({ a: { order: 1 } }, 'a', false)).toEqual({});
  });
});
