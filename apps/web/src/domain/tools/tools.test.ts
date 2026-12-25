import { describe, expect, it } from 'vitest';
import {
  readToolsCollapsed,
  readToolsViewMode,
  writeToolsCollapsed,
  writeToolsViewMode,
  type ToolsStorage,
} from './prefs.ts';
import {
  epilogueRef,
  findRelatedRef,
  findToolRef,
  locateTool,
  nextToolToRead,
  numberedRefs,
  orderedRefs,
  prefaceRef,
  sectionProgress,
  sectionToolRefs,
  toolNeighbors,
  toolReadCount,
  toolTag,
  toolTotals,
} from './tools.ts';
import type { ToolMeta, ToolsCatalog } from './types.ts';

function meta(id: string, no: number | null, title: string, related: ToolMeta['related'] = []): ToolMeta {
  return {
    id,
    no,
    title,
    lead: title.split('：')[0] ?? title,
    sub: '',
    chars: 1000,
    minutes: 4,
    abstract: `摘要 ${id}`,
    keywords: ['关键词'],
    profile: `画像 ${id}`,
    related,
  };
}

const catalog: ToolsCatalog = {
  version: 1,
  title: '思维工具',
  sections: [
    {
      id: 'alpha',
      ordinal: '01',
      name: '甲板块',
      blurb: '',
      count: 2,
      tools: [meta('001', 1, '一：甲', [{ id: 'r-1', title: '延伸一' }]), meta('002', 2, '二：乙')],
      extras: [{ ...meta('e-1', null, '加餐'), sectionId: 'alpha' }],
    },
    {
      id: 'learning',
      ordinal: '04',
      name: '学习教育',
      blurb: '',
      count: 1,
      tools: [meta('003', 3, '三：丙')],
    },
  ],
  bookends: { preface: meta('preface', 0, '发刊词'), epilogue: meta('epilogue', 100, '尾声') },
};

describe('思维工具目录纯逻辑', () => {
  it('线性阅读顺序是卷首 → 99 讲 → 尾声，加餐不插进翻页序列', () => {
    expect(orderedRefs(catalog).map((ref) => ref.id)).toEqual(['preface', '001', '002', '003', 'epilogue']);
    expect(numberedRefs(catalog).map((ref) => ref.id)).toEqual(['001', '002', '003']);
    expect(prefaceRef(catalog).kind).toBe('preface');
    expect(epilogueRef(catalog).kind).toBe('epilogue');
    expect(toolTotals(catalog)).toEqual({ sections: 2, tools: 3 });
  });

  it('板块引用区分讲次与延伸加餐，并按板块带出标签', () => {
    const refs = sectionToolRefs(catalog.sections[0]!);
    expect(refs.map((ref) => [ref.id, ref.kind])).toEqual([
      ['001', 'tool'],
      ['002', 'tool'],
      ['e-1', 'extra'],
    ]);
    expect(toolTag(refs[0]!)).toBe('思维工具/甲板块');
    expect(toolTag(epilogueRef(catalog))).toBe('思维工具');
  });

  it('上一篇 / 下一篇沿线性顺序走，页首页尾没有越界', () => {
    expect(toolNeighbors(catalog, '001')).toMatchObject({ prev: { id: 'preface' }, next: { id: '002' } });
    expect(toolNeighbors(catalog, '003')).toMatchObject({ prev: { id: '002' }, next: { id: 'epilogue' } });
    expect(toolNeighbors(catalog, 'preface')).toEqual({ prev: null, next: expect.objectContaining({ id: '001' }) });
    expect(toolNeighbors(catalog, 'epilogue')).toEqual({ prev: expect.objectContaining({ id: '003' }), next: null });
    expect(toolNeighbors(catalog, 'e-1')).toEqual({ prev: null, next: null });
  });

  it('继续读跳过已读；已读只统计编号讲次', () => {
    expect(nextToolToRead(catalog, ['preface']).id).toBe('001');
    expect(nextToolToRead(catalog, ['001', '002']).id).toBe('003');
    expect(nextToolToRead(catalog, ['001', '002', '003']).id).toBe('001');
    expect(toolReadCount(catalog, ['preface', '001', 'e-1', 'epilogue'])).toBe(1);
  });

  it('路由 id 能定位到正文来源：讲次 / 加餐 / 卷首 / 延伸阅读 / 未知（旧附录 id 不再命中）', () => {
    expect(findToolRef(catalog, '002')).toMatchObject({ kind: 'tool', sectionName: '甲板块' });
    expect(locateTool(catalog, '001')).toMatchObject({ kind: 'tool', sectionId: 'alpha' });
    expect(locateTool(catalog, 'e-1')).toMatchObject({ kind: 'extra', sectionId: 'alpha' });
    expect(locateTool(catalog, 'preface')).toMatchObject({ kind: 'preface', sectionId: 'bookends' });
    expect(locateTool(catalog, 'a-1')).toBeNull();
    expect(findToolRef(catalog, 'a-1')).toBeNull();
    expect(locateTool(catalog, 'r-1')).toMatchObject({ kind: 'related', sectionId: 'alpha', relatedTitle: '延伸一' });
    expect(findRelatedRef(catalog, 'r-1')?.parent.id).toBe('001');
    expect(locateTool(catalog, 'nope')).toBeNull();
    expect(findToolRef(catalog, 'nope')).toBeNull();
  });
});

describe('思维工具首页偏好', () => {
  it('折叠集合写入本机存储；未设置或异常 JSON 返回 null（首页默认全收起）', () => {
    const data = new Map<string, string>();
    const storage: ToolsStorage = {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => {
        data.set(key, value);
      },
    };
    expect(readToolsCollapsed(storage)).toBeNull();
    writeToolsCollapsed(['alpha', 'alpha', '', 'learning'], storage);
    expect(readToolsCollapsed(storage)).toEqual(['alpha', 'learning']);
    writeToolsCollapsed([], storage);
    expect(readToolsCollapsed(storage)).toEqual([]);
    data.set('note.tools.collapsed.v1', '{not json');
    expect(readToolsCollapsed(storage)).toBeNull();
    expect(readToolsCollapsed(null)).toBeNull();
  });

  it('视图模式默认网格，可写入列表并读回，异常值回退网格', () => {
    const data = new Map<string, string>();
    const storage: ToolsStorage = {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => {
        data.set(key, value);
      },
    };
    expect(readToolsViewMode(storage)).toBe('grid');
    writeToolsViewMode('list', storage);
    expect(readToolsViewMode(storage)).toBe('list');
    data.set('note.tools.view.v1', 'masonry');
    expect(readToolsViewMode(storage)).toBe('grid');
    expect(readToolsViewMode(null)).toBe('grid');
  });
});

describe('思维工具板块进度', () => {
  it('板块已读只数编号讲次，下一讲取该板块首个未读', () => {
    const section = catalog.sections[0]!;
    expect(sectionProgress(section, [])).toMatchObject({ read: 0, total: 2, next: { id: '001' } });
    expect(sectionProgress(section, ['001', 'e-1'])).toMatchObject({ read: 1, total: 2, next: { id: '002' } });
    expect(sectionProgress(section, ['001', '002'])).toMatchObject({ read: 2, total: 2, next: null });
  });
});