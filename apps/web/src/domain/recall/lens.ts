/** 回看台时间镜头（ADR-0065）：五个既有回看路由的镜头顺序与当前项判定（纯函数，不改路由解析） */
import type { RecallNavKey } from '../prefs/navGroups.ts';

export interface RecallLensTab {
  key: RecallNavKey;
  /** 既有回看路由（深链原样保留，不新增地址） */
  route: string;
}

/** 镜头条顺序：今日 → 本周 → 漫步 → 地图 → 统计 */
export const RECALL_LENS_TABS: readonly RecallLensTab[] = [
  { key: 'review', route: '#/review' },
  { key: 'weekly', route: '#/weekly' },
  { key: 'random', route: '#/random' },
  { key: 'map', route: '#/map' },
  { key: 'stats', route: '#/stats' },
];

/** 当前页对应的镜头键；不在五个回看页时返回 null（不渲染镜头条） */
export function currentLensKey(view: string): RecallNavKey | null {
  return RECALL_LENS_TABS.find((tab) => tab.key === view)?.key ?? null;
}
