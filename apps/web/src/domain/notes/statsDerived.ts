/** 统计派生量的按快照缓存（M95-02）：侧栏已算过的热力 / 标签直接复用；同一份笔记 + 同一天重复进入统计页不再重算。 */
import { memoByNotes } from './derivedCache.ts';
import { heatmap, type HeatCell } from './heat.ts';
import { computeOverview, hourSeries, lengthSeries, weekdaySeries, weekHourMatrix } from './stats.ts';
import { monthPulse, rhythmProfile, todayCount, topTagShare } from './statsInsights.ts';
import { tagCounts, type NoteView } from './view.ts';

/** 近 N 天热力（按天粒度）：侧栏与统计页共用同一份结果 */
export function cachedHeatmap(notes: NoteView[], dayNow: number, days = 365): HeatCell[] {
  return memoByNotes(notes, `heatmap:${dayNow}:${days}`, () => heatmap(notes, dayNow, days));
}

/** 标签计数（侧栏与统计页共用同一份结果） */
export function cachedTagCounts(notes: NoteView[]) {
  return memoByNotes(notes, 'tagCounts', () => tagCounts(notes));
}

/** 统计页一次进入所需的全部派生量（按 notes 快照 + 当天缓存） */
export function statsDerived(notes: NoteView[], dayNow: number) {
  return memoByNotes(notes, `stats:${dayNow}`, () => {
    const hours = hourSeries(notes);
    const weekdays = weekdaySeries(notes);
    const tags = cachedTagCounts(notes);
    return {
      overview: computeOverview(notes, dayNow),
      cells: cachedHeatmap(notes, dayNow, 365),
      hours,
      weekdays,
      lengths: lengthSeries(notes),
      tags,
      matrix: weekHourMatrix(notes),
      pulse: monthPulse(notes, dayNow),
      rhythm: rhythmProfile(hours, weekdays),
      todayNotes: todayCount(notes, dayNow),
      topTag: topTagShare(tags),
    };
  });
}