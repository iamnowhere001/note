/** 认知地图的共享类型与度量常量（M43-01 / ADR-0028）。 */
import type { NoteView } from '../notes/view.ts';

export type MapNoteInput = Pick<NoteView, 'id' | 'content' | 'createdAt' | 'deletedAt'>;

export type RegionKind = 'tag' | 'cluster' | 'residual';

export interface MapRegion {
  id: string;
  kind: RegionKind;
  name: string;
  /** 标签高地：顶层标签 key 与展示名（用于跳转标签页）；否则为 null */
  tagKey: string | null;
  tagName: string | null;
  /** 按创建时间倒序的笔记 id */
  noteIds: string[];
  /** 代表笔记（至多 3 张，按与区域中心的相似度排序） */
  sampleIds: string[];
  /** 从这片高地开始漫步时的起点笔记 */
  pivotId: string;
  count: number;
  share: number;
  oldestAt: number;
  newestAt: number;
  recentCount: number;
  clues: string[];
  /** 布局坐标（视口 1000×620 空间） */
  x: number;
  y: number;
  /** 等高线影响半径（像素） */
  radius: number;
  /** 0–1 的相对高度（笔记越多越高） */
  height: number;
}

export interface MapEdge {
  a: string;
  b: string;
  weight: number;
  percent: number;
  sharedTags: string[];
  clues: string[];
}

export interface MapHighlights {
  largestId: string | null;
  oldestId: string | null;
  recentId: string | null;
  strongestEdge: MapEdge | null;
}

export interface CognitiveMap {
  total: number;
  regions: MapRegion[];
  edges: MapEdge[];
  highlights: MapHighlights;
  maxCount: number;
}

export interface BuildMapOptions {
  maxRegions?: number;
  maxTagRegions?: number;
  maxClusters?: number;
  /** 未打标笔记归到最近标签高地的最低余弦相似度 */
  assignMin?: number;
  /** 未打标笔记之间聚成新高地的最低余弦相似度 */
  clusterMin?: number;
  recentDays?: number;
}

export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 620;
export const MAP_DEFAULTS = {
  maxRegions: 12,
  maxTagRegions: 7,
  maxClusters: 4,
  assignMin: 0.14,
  clusterMin: 0.12,
  recentDays: 30,
} as const;