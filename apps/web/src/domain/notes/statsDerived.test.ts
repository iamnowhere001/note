import { describe, expect, it } from 'vitest';
import { clearMemoFor } from './derivedCache.ts';
import { heatmap } from './heat.ts';
import { computeOverview } from './stats.ts';
import { cachedHeatmap, cachedTagCounts, statsDerived } from './statsDerived.ts';
import { startOfLocalDay, tagCounts, type NoteView } from './view.ts';

const NOW = new Date(2026, 11, 22, 15, 30, 0).getTime();

function note(id: string, createdAt: number, content: string): NoteView {
  return { id, content, createdAt, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] };
}

function sampleNotes(): NoteView[] {
  return [
    note('a', new Date(2026, 11, 20, 9, 0).getTime(), '#工作 今天写了第一版方案'),
    note('b', new Date(2026, 11, 21, 10, 0).getTime(), '#学习 读了一会儿书'),
    note('c', new Date(2026, 11, 22, 8, 0).getTime(), '#工作 #学习 复盘'),
  ];
}

describe('统计派生缓存（M95-02）', () => {
  it('同一份笔记 + 同一天返回同一份结果，重复进入不再重算', () => {
    const notes = sampleNotes();
    clearMemoFor(notes);
    const day = startOfLocalDay(NOW);
    const first = statsDerived(notes, day);
    const second = statsDerived(notes, day);
    expect(second).toBe(first);
  });

  it('结果与逐项直接计算一致', () => {
    const notes = sampleNotes();
    clearMemoFor(notes);
    const day = startOfLocalDay(NOW);
    const d = statsDerived(notes, day);
    expect(d.overview).toEqual(computeOverview(notes, day));
    expect(d.cells).toEqual(heatmap(notes, day, 365));
    expect(d.tags).toEqual(tagCounts(notes));
    expect(d.todayNotes).toBe(1);
  });

  it('侧栏先算过的热力与标签被统计页直接复用（同一引用）', () => {
    const notes = sampleNotes();
    clearMemoFor(notes);
    const day = startOfLocalDay(NOW);
    const heat = cachedHeatmap(notes, day, 365);
    const tags = cachedTagCounts(notes);
    const d = statsDerived(notes, day);
    expect(d.cells).toBe(heat);
    expect(d.tags).toBe(tags);
  });

  it('跨天或换成新快照（笔记有变更）会重新计算', () => {
    const notes = sampleNotes();
    clearMemoFor(notes);
    const day = startOfLocalDay(NOW);
    const a = statsDerived(notes, day);
    const nextDay = statsDerived(notes, day + 24 * 60 * 60 * 1000);
    expect(nextDay).not.toBe(a);
    // 同一天凌晨 → 当晚：同属一天，命中同一份
    expect(statsDerived(notes, startOfLocalDay(NOW + 8 * 3600_000))).toBe(a);
    const edited = sampleNotes();
    clearMemoFor(edited);
    expect(statsDerived(edited, day)).not.toBe(a);
  });
});