import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as view from './view.ts';
import { dateKey, dayLabel } from './viewBase.ts';
import { splitCardTags } from './viewText.ts';
import { buildTagTree } from './viewTags.ts';
import { searchNotes } from './viewSearch.ts';

const src = (name: string): string => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
const lines = (name: string): number => src(name).replace(/\n$/, '').split('\n').length;

describe('M101-04 domain/notes/view 模块边界', () => {
  it('拆为基础 / 文本 / 标签 / 搜索四个子模块，view.ts 为稳定出口', () => {
    expect(typeof dateKey).toBe('function');
    expect(typeof dayLabel).toBe('function');
    expect(typeof splitCardTags).toBe('function');
    expect(typeof buildTagTree).toBe('function');
    expect(typeof searchNotes).toBe('function');
    for (const name of ['view.ts', 'viewBase.ts', 'viewText.ts', 'viewTags.ts', 'viewSearch.ts']) {
      expect(lines(name), name).toBeLessThanOrEqual(300);
    }
    // 共用类型只有一个来源：NoteView 定义在 viewBase.ts，其余子模块从它导入
    expect(src('viewBase.ts')).toMatch(/export interface NoteView/);
    for (const name of ['viewText.ts', 'viewTags.ts', 'viewSearch.ts']) {
      expect(src(name), name).not.toMatch(/export interface NoteView/);
    }
  });

  it('view.ts 再导出覆盖原有公共能力（导入方无需改路径）', () => {
    const expected = [
      'startOfLocalDay', 'dateKey', 'formatTime', 'formatMonthDayTime', 'formatFullDate', 'formatCardTime', 'formatCardTimeCompact', 'formatDateTimeSec',
      'dayLabel', 'dayFolioOf', 'activeNotes', 'sortByCreatedDesc', 'splitPinned', 'groupByDay',
      'noteCharCount', 'cachedParseTags', 'cachedUniqueTags', 'splitCardTags',
      'computeStats', 'sideCharStat', 'tagCounts', 'buildTagTree', 'findTagNode', 'pinnedTagList', 'tagAncestors',
      'filterByTag', 'notesOnDate', 'appendTagIfMissing', 'parseQuery', 'searchNotes',
      'monthly', 'filterReviewScope', 'pickRandom', 'dataSummaryOf',
    ];
    for (const name of expected) expect(typeof (view as Record<string, unknown>)[name], name).toBe('function');
  });
});