import { describe, expect, it } from 'vitest';
import { clearMemoFor } from '../notes/derivedCache.ts';
import type { NoteView } from '../notes/view.ts';
import { buildCognitiveMap } from './cognitiveMap.ts';
import { cachedCognitiveMap } from './cognitiveMapCache.ts';
import { filterNotesByWindow } from './mapWindow.ts';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 22, 4, 0, 0);

function mk(id: string, content: string, daysAgo: number): NoteView {
  return { id, content, createdAt: NOW - daysAgo * DAY, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] };
}

function sampleNotes(): NoteView[] {
  return [mk('a', '#读书 今天读完一章', 3), mk('b', '#读书 读书笔记续写', 2), mk('c', '#工作 写方案', 1)];
}

describe('认知地图建图缓存（M95-02）', () => {
  it('同一份笔记 + 时间窗 + 当天返回同一张地图（重复进入零重算）', () => {
    const notes = sampleNotes();
    clearMemoFor(notes);
    const first = cachedCognitiveMap(notes, 'all', NOW);
    const second = cachedCognitiveMap(notes, 'all', NOW);
    expect(second).toBe(first);
    expect(first).toEqual(buildCognitiveMap(notes, NOW));
  });

  it('时间窗不同各自建图，且只用窗口内笔记', () => {
    const notes = sampleNotes();
    clearMemoFor(notes);
    const all = cachedCognitiveMap(notes, 'all', NOW);
    const d90 = cachedCognitiveMap(notes, 'd90', NOW);
    expect(d90).not.toBe(all);
    expect(d90.total).toBe(filterNotesByWindow(notes, 'd90', NOW).length);
  });

  it('跨天或换成新快照（新增/编辑笔记）会重新建图', () => {
    const notes = sampleNotes();
    clearMemoFor(notes);
    const day1 = cachedCognitiveMap(notes, 'all', NOW);
    const day2 = cachedCognitiveMap(notes, 'all', NOW + DAY);
    expect(day2).not.toBe(day1);
    const edited = sampleNotes();
    clearMemoFor(edited);
    expect(cachedCognitiveMap(edited, 'all', NOW)).not.toBe(day1);
  });
});