/** 板块深读（02–09）：把每个板块的编号讲次接成一张「骨架 → 读法 → 接线 → 自检」图（纯数据与纯函数）。
 *  各板块的编辑内容拆在 `./atlas/*.ts`，本文件只做类型、索引与路由；原文只保留正文，深度解读集中在这里（ADR-0056）。 */
import { DECISION_ATLAS } from './atlas/decision.ts';
import { GROWTH_ATLAS } from './atlas/growth.ts';
import { EVOLUTION_ATLAS } from './atlas/evolution.ts';
import { LEADER_ATLAS } from './atlas/leader.ts';
import { LEARNING_ATLAS } from './atlas/learning.ts';
import { META_ATLAS } from './atlas/meta.ts';
import { MONEY_ATLAS } from './atlas/money.ts';
import { SOCIETY_ATLAS } from './atlas/society.ts';
import { WORLDVIEW_ATLAS } from './atlas/worldview.ts';

export interface AtlasTool {
  /** 对应原文讲次 id（'007'–'099'） */
  toolId: string;
  /** 讲次短名：复盘用，不替代标题 */
  name: string;
  /** 这一讲在板块骨架里的职能（4–6 字） */
  role: string;
  /** 它回答的问题 */
  question: string;
  /** 一句话判词 */
  oneLine: string;
  /** 读法：这一讲到底在说什么、为什么成立（2 段） */
  reading: readonly string[];
  /** 它推翻的旧默认（01 六块基石有；02–09 可缺省） */
  overturns?: string;
  /** 容易读偏成什么 */
  misread: string;
  /** 怎么用：一个可执行的动作 */
  lever: string;
  /** 自检问句 */
  ask: string;
}

export interface AtlasGroup {
  key: string;
  /** 层名：第一层 · 动力（引擎）…… */
  label: string;
  /** 这一层解决什么 */
  hint: string;
  toolIds: readonly string[];
  /** 这一层走完、交给下一层的转折句 */
  handoff?: string;
}

export interface SectionAtlas {
  sectionId: string;
  ordinal: string;
  name: string;
  /** 深读页大标题（板块名 + 主张） */
  title: string;
  lead: string;
  /** 一句话立论 */
  thesis: string;
  thesisNote: string;
  groups: readonly AtlasGroup[];
  /** 板块内全部讲次的读法（按讲次顺序） */
  tools: readonly AtlasTool[];
  /** 自检问题的 toolId（问题正文用该讲的 ask） */
  questions: readonly string[];
  close: string;
}

export const SECTION_ATLAS_LIST: readonly SectionAtlas[] = [
  WORLDVIEW_ATLAS,
  GROWTH_ATLAS,
  DECISION_ATLAS,
  LEARNING_ATLAS,
  MONEY_ATLAS,
  SOCIETY_ATLAS,
  LEADER_ATLAS,
  EVOLUTION_ATLAS,
  META_ATLAS,
];

const ATLAS_BY_SECTION = new Map(SECTION_ATLAS_LIST.map((atlas) => [atlas.sectionId, atlas]));

export function sectionAtlases(): readonly SectionAtlas[] {
  return SECTION_ATLAS_LIST;
}

export function sectionAtlasOf(sectionId: string): SectionAtlas | null {
  return ATLAS_BY_SECTION.get(sectionId) ?? null;
}

export function atlasHasTool(sectionId: string, toolId: string): boolean {
  return sectionAtlasOf(sectionId)?.tools.some((tool) => tool.toolId === toolId) ?? false;
}

export function atlasTool(sectionId: string, toolId: string): AtlasTool | null {
  return sectionAtlasOf(sectionId)?.tools.find((tool) => tool.toolId === toolId) ?? null;
}

/** 深读页路由：`#/learn/deep/<sectionId>` 或 `#/learn/deep/<sectionId>/<toolId>`；不是深读页返回 null */
export function parseSectionAtlasRoute(learnId: string | null): { sectionId: string; focus: string | null } | null {
  if (!learnId) return null;
  // `#/learn/diji` 是 01 板块脉络的旧入口，解析到与 `deep/worldview` 等价的状态
  const legacy = /^diji(?:\/([0-9a-z-]+))?$/.exec(learnId);
  if (legacy) {
    const focus = legacy[1] && atlasHasTool('worldview', legacy[1]) ? legacy[1] : null;
    return { sectionId: 'worldview', focus };
  }
  const match = /^deep\/([a-z]+)(?:\/([0-9a-z-]+))?$/.exec(learnId);
  if (!match) return null;
  const atlas = ATLAS_BY_SECTION.get(match[1]!);
  if (!atlas) return null;
  const focus = match[2] && atlas.tools.some((tool) => tool.toolId === match[2]) ? match[2] : null;
  return { sectionId: atlas.sectionId, focus };
}

export function sectionAtlasHash(sectionId: string, focusToolId?: string | null): string {
  const base = `#/learn/deep/${sectionId}`;
  return focusToolId && atlasHasTool(sectionId, focusToolId) ? `${base}/${focusToolId}` : base;
}