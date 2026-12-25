/** 认知地图建图结果的按快照缓存（M95-02）：同一份笔记 + 时间窗 + 同一天重复进入地图直接命中，不再重算整张地形。 */
import { memoByNotes } from '../notes/derivedCache.ts';
import type { NoteView } from '../notes/view.ts';
import { buildCognitiveMap, type CognitiveMap } from './cognitiveMap.ts';
import { filterNotesByWindow, type MapWindow } from './mapWindow.ts';

export function cachedCognitiveMap(notes: readonly NoteView[], win: MapWindow, dayNow: number): CognitiveMap {
  return memoByNotes(notes, `map:${win}:${dayNow}`, () =>
    buildCognitiveMap([...filterNotesByWindow(notes, win, dayNow)], dayNow),
  );
}