import { describe, expect, it } from 'vitest';
import type { ToolMeta, ToolSection, ToolsCatalog } from './types.ts';
import { parseSearchTerms, searchTools } from './search.ts';

function meta(partial: Partial<ToolMeta> & Pick<ToolMeta, 'id' | 'no' | 'title' | 'lead'>): ToolMeta {
  return {
    sub: '',
    chars: 4000,
    minutes: 8,
    abstract: '',
    keywords: [],
    profile: '',
    ...partial,
  };
}

const growth: ToolSection = {
  id: 'growth',
  ordinal: '02',
  name: '成长战略',
  blurb: '把力气用在对的地方',
  count: 2,
  tools: [
    meta({
      id: '007',
      no: 7,
      title: '能耐需求定理：君子不器',
      lead: '能耐需求定理',
      sub: '君子不器',
      abstract: '能力不是先长出来的，是被真实的问题拉出来的。',
      keywords: ['成长', '需求', '能力'],
    }),
    meta({
      id: '031',
      no: 31,
      title: '状态杠杆：你不是不努力，你是没做在点子上',
      lead: '状态杠杆',
      sub: '你不是不努力，你是没做在点子上',
      abstract: '先调状态再谈效率，杠杆点在身体与节奏。',
      keywords: ['状态杠杆', '节奏', '谋定'],
    }),
  ],
};

const decision: ToolSection = {
  id: 'decision',
  ordinal: '03',
  name: '决策判断',
  blurb: '在不确定里下注',
  count: 1,
  tools: [
    meta({
      id: '025',
      no: 25,
      title: '贝叶斯先验：判断是主观的，但可以更科学一点',
      lead: '贝叶斯先验',
      sub: '判断是主观的，但可以更科学一点',
      abstract: '用先验概率与 OODA 环校准自己的判断。',
      keywords: ['贝叶斯先验', '先验概率', '判断'],
    }),
  ],
};

const catalog: ToolsCatalog = {
  version: 1,
  title: '现代思维工具 100 讲',
  sections: [growth, decision],
  bookends: {
    preface: meta({ id: 'preface', no: null, title: '发刊词：为什么要有一套思维工具', lead: '发刊词', sub: '为什么要有一套思维工具', keywords: ['发刊词'] }),
    epilogue: meta({ id: 'epilogue', no: 100, title: '尾声：探索和生发', lead: '尾声', sub: '探索和生发', keywords: ['尾声', '生发'] }),
  },
};

describe('思维工具目录检索', () => {
  it('空串与纯空白返回空结果', () => {
    expect(searchTools(catalog, '')).toEqual([]);
    expect(searchTools(catalog, '   \u3000 ')).toEqual([]);
    expect(parseSearchTerms('  回看\u3000回看  看  ')).toEqual(['回看', '看']);
  });

  it('标题、关键词与摘要均可命中，结果带上命中的查询词', () => {
    const hits = searchTools(catalog, '贝叶斯');
    expect(hits.map((hit) => hit.ref.id)).toEqual(['025']);
    expect(hits[0]!.terms).toEqual(['贝叶斯']);
    expect(searchTools(catalog, '谋定').map((hit) => hit.ref.id)).toEqual(['031']);
    expect(searchTools(catalog, '真实的问题').map((hit) => hit.ref.id)).toEqual(['007']);
  });

  it('多个词按 AND 收窄，且英文大小写不敏感', () => {
    expect(searchTools(catalog, '状态 杠杆').map((hit) => hit.ref.id)).toEqual(['031']);
    expect(searchTools(catalog, '状态 贝叶斯')).toEqual([]);
    expect(searchTools(catalog, 'ooda').map((hit) => hit.ref.id)).toEqual(['025']);
  });

  it('按板块名或序号可筛出该板块讲次，同分保持阅读顺序', () => {
    expect(searchTools(catalog, '成长战略').map((hit) => hit.ref.id)).toEqual(['007', '031']);
    expect(searchTools(catalog, '决策判断').map((hit) => hit.ref.id)).toEqual(['025']);
  });

  it('相关度排序：标题/主词命中优先于摘要与板块名，同分按目录顺序', () => {
    const hits = searchTools(catalog, '判断');
    // 025：摘要与副题含「判断」，且关键词含「判断」；其它条目只靠板块次」
    expect(hits[0]!.ref.id).toBe('025');
    const ties = searchTools(catalog, '成长战略');
    expect(ties.map((hit) => hit.score)).toEqual([2, 2]);
  });

  it('卷首与尾声也可检索到，并保留各自标签', () => {
    expect(searchTools(catalog, '发刊词').map((hit) => hit.ref.id)).toEqual(['preface']);
    expect(searchTools(catalog, '生发').map((hit) => hit.ref.kind)).toEqual(['epilogue']);
  });
});