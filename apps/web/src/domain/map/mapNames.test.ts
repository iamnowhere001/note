import { describe, expect, it } from 'vitest';
import {
  cleanClause,
  clusterRegionName,
  isOpaqueText,
  MAP_REGION_NAME_MAX,
  singleNoteRegionName,
  uniqueRegionName,
} from './mapNames.ts';
import { extractTerms, isStopTerm } from './mapTerms.ts';

const TOKEN = 'sxro1nml3j76kwk8zvzb2nqppdxbejlk4ay8rpqv2g';

describe('认知地图：高地命名清洗与去重（M59-01）', () => {
  it('识别原始 ID / 链接 / 纯数字符号为不可读片段', () => {
    expect(isOpaqueText(TOKEN)).toBe(true);
    expect(isOpaqueText('5xro1nml3j76kwk8zvzb2nqppdxbejlk4ay8rpqv2g')).toBe(true);
    expect(isOpaqueText('https://example.com/a?b=1')).toBe(true);
    expect(isOpaqueText('2026-12-23')).toBe(true);
    expect(isOpaqueText('😀😀')).toBe(true);
    expect(isOpaqueText('读书笔记')).toBe(false);
    expect(isOpaqueText('Inbox')).toBe(false);
    expect(isOpaqueText('architecture')).toBe(false);
  });

  it('首句清洗去掉链接、Markdown 标记与首尾标点', () => {
    expect(cleanClause('**重读旧笔记**')).toBe('重读旧笔记');
    expect(cleanClause('  - 愿意回头看才算数， ')).toBe('愿意回头看才算数');
    expect(cleanClause('1. 周末去东湖骑车')).toBe('周末去东湖骑车');
    expect(cleanClause('https://example.com/x')).toBe('');
    expect(cleanClause(TOKEN)).toBe('');
  });

  it('单条笔记优先首句（限 8 字），首句不可读时退到线索词', () => {
    expect(singleNoteRegionName('睡不好就什么都做不动，先把睡眠守住。', ['睡眠'])).toBe('睡不好就什么都做');
    expect(singleNoteRegionName(TOKEN, ['睡眠', '作息'])).toBe('睡眠');
    expect(singleNoteRegionName(`${TOKEN}，后面才是正文`, ['睡眠', '作息'])).toBe('后面才是正文');
    expect(singleNoteRegionName('https://example.com/x', [])).toBe('');
    expect(singleNoteRegionName('2026-12-23', ['晨间'])).toBe('晨间');
  });

  it('内容簇用线索词配对并忽略不可读线索；最终长度不超过上限', () => {
    expect(clusterRegionName('正文', ['睡眠', '作息', '注意力'], 3)).toBe('睡眠 · 作息');
    expect(clusterRegionName('正文', [TOKEN, '睡眠'], 3)).toBe('睡眠');
    const name = clusterRegionName('正文', ['a very long english word', 'another long phrase'], 3);
    expect([...name].length).toBeLessThanOrEqual(MAP_REGION_NAME_MAX);
    const single = clusterRegionName(TOKEN, [], 1);
    expect(single).toBe('随记');
    expect(isOpaqueText(single)).toBe(false);
  });

  it('同图重名自动追加序号且仍遵守长度上限', () => {
    const used = new Set<string>();
    expect(uniqueRegionName('随记', used)).toBe('随记');
    expect(uniqueRegionName('随记', used)).toBe('随记 2');
    expect(uniqueRegionName('随记', used)).toBe('随记 3');
    const long = uniqueRegionName('一二三四五六七八九十十一十二', used);
    expect([...long].length).toBe(MAP_REGION_NAME_MAX);
    const second = uniqueRegionName('一二三四五六七八九十十一十二', used);
    expect(second).not.toBe(long);
    expect([...second].length).toBeLessThanOrEqual(MAP_REGION_NAME_MAX);
    expect(new Set(used).size).toBe(5);
  });

  it('线索词抽取过滤长随机 token，正常英文词保留', () => {
    expect(isStopTerm(TOKEN)).toBe(true);
    expect(isStopTerm('deadbeefcafe')).toBe(true);
    expect(isStopTerm('architecture')).toBe(false);
    expect(extractTerms(`${TOKEN} 睡眠质量`)).not.toContain(TOKEN);
    expect(extractTerms('architecture review')).toEqual(expect.arrayContaining(['architecture', 'review']));
  });
});
