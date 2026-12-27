/** 九板块总图的派生视图：单一事实来自 sectionAtlas、relations、foundation 与 bookends（纯函数，不碰 DOM）。 */
import { FOUNDATION_STONES } from './foundation.ts';
import { BOOKEND_SECTION_LINKS, type BookendKind } from './atlas/bookends.ts';
import {
  METHOD_SECTION_ORDER,
  SECTION_ORDER,
  SECTION_RELATION_PAIRS,
  type SectionId,
} from './atlas/relations.ts';
import {
  sectionAtlasOf,
  sectionAtlases,
  type AtlasGroup,
  type AtlasTool,
  type SectionAtlas,
} from './sectionAtlas.ts';

export const ATLAS_SECTION_IDS: readonly SectionId[] = SECTION_ORDER;

const ORDINAL_TO_SECTION: Record<string, Exclude<SectionId, 'worldview'>> = {
  '02': 'growth',
  '03': 'decision',
  '04': 'learning',
  '05': 'money',
  '06': 'society',
  '07': 'leader',
  '08': 'evolution',
  '09': 'meta',
};

const SECTION_TO_ORDINAL: Record<Exclude<SectionId, 'worldview'>, string> = {
  growth: '02',
  decision: '03',
  learning: '04',
  money: '05',
  society: '06',
  leader: '07',
  evolution: '08',
  meta: '09',
};

export interface SectionConnection {
  sectionId: Exclude<SectionId, 'worldview'>;
  /** 本板块 → 对方 */
  outReason: string;
  /** 对方 → 本板块 */
  inReason: string;
}

export interface FoundationSupport {
  stoneId: string;
  stoneName: string;
  reason: string;
}

/** 01 托举的 8 个板块（从 FOUNDATION_STONES.supports 派生） */
export function sectionsSupportedByFoundation(): {
  sectionId: Exclude<SectionId, 'worldview'>;
  ordinal: string;
  name: string;
  stones: { stoneId: string; stoneName: string; reason: string }[];
}[] {
  return METHOD_SECTION_ORDER.map((sectionId) => {
    const atlas = sectionAtlasOf(sectionId);
    const stones: { stoneId: string; stoneName: string; reason: string }[] = [];
    for (const stone of FOUNDATION_STONES) {
      const hit = stone.supports.find((support) => ORDINAL_TO_SECTION[support.ordinal] === sectionId);
      if (hit) stones.push({ stoneId: stone.toolId, stoneName: stone.name, reason: hit.reason });
    }
    return {
      sectionId,
      ordinal: SECTION_TO_ORDINAL[sectionId],
      name: atlas?.name ?? sectionId,
      stones,
    };
  });
}

/** 02–09 踩在哪些基石上：按 001–006 顺序，理由来自 foundation.ts */
export function foundationSupportOf(sectionId: string): FoundationSupport[] {
  const out: FoundationSupport[] = [];
  for (const stone of FOUNDATION_STONES) {
    const hit = stone.supports.find((support) => ORDINAL_TO_SECTION[support.ordinal] === sectionId);
    if (hit) out.push({ stoneId: stone.toolId, stoneName: stone.name, reason: hit.reason });
  }
  return out;
}

/** 一块基石托起哪些板块（总图 / 01 脉络接线用） */
export function supportersOfStone(stoneId: string): { sectionId: Exclude<SectionId, 'worldview'>; ordinal: string; name: string; reason: string }[] {
  const stone = FOUNDATION_STONES.find((item) => item.toolId === stoneId);
  if (!stone) return [];
  return stone.supports.flatMap((support) => {
    const sectionId = ORDINAL_TO_SECTION[support.ordinal];
    if (!sectionId) return [];
    return [{ sectionId, ordinal: support.ordinal, name: support.name, reason: support.reason }];
  });
}

/** 某个板块与其他 8 个方法板块的双向接线；无连接的不补成完全图 */
export function sectionConnections(sectionId: string): SectionConnection[] {
  if (sectionId === 'worldview') return [];
  const out: SectionConnection[] = [];
  for (const pair of SECTION_RELATION_PAIRS) {
    if (pair.a === sectionId) {
      out.push({ sectionId: pair.b, outReason: pair.aToB, inReason: pair.bToA });
    } else if (pair.b === sectionId) {
      out.push({ sectionId: pair.a, outReason: pair.bToA, inReason: pair.aToB });
    }
  }
  const order = new Map(METHOD_SECTION_ORDER.map((id, index) => [id, index]));
  return out.sort((x, y) => (order.get(x.sectionId) ?? 0) - (order.get(y.sectionId) ?? 0));
}

/** 每个板块的接线度数（出 / 入两条方向理由都有，所以数值相等） */
export function sectionRelationCounts(sectionId: string): { out: number; in: number; pairs: number } {
  const connections = sectionConnections(sectionId);
  return { out: connections.length, in: connections.length, pairs: connections.length };
}

export interface BookendLinkRef {
  kind: BookendKind;
  chapterKey: string;
  reason: string;
}

/** 书挡关联：板块脉络的「卷首 / 尾声」行与总图门共用 bookends.ts 的同一份总表 */
export function bookendLinksOf(sectionId: string): BookendLinkRef[] {
  const link = BOOKEND_SECTION_LINKS.find((item) => item.sectionId === sectionId);
  if (!link) return [];
  return [
    { kind: 'preface', chapterKey: link.preface.chapterKey, reason: link.preface.reason },
    { kind: 'epilogue', chapterKey: link.epilogue.chapterKey, reason: link.epilogue.reason },
  ];
}

/** 板块的短层名：`第一层 · 动力（引擎）` → `动力` */
export function layerName(label: string): string {
  const match = /·\s*([^（(]+)/.exec(label);
  return (match?.[1] ?? label).trim();
}

export function atlasLayerNames(atlas: SectionAtlas): string[] {
  return atlas.groups.map((group) => layerName(group.label));
}

export function atlasToolCount(atlas: SectionAtlas): number {
  return atlas.groups.reduce((sum, group) => sum + group.toolIds.length, 0);
}

export function atlasReadCount(atlas: SectionAtlas, read: readonly string[]): number {
  return atlas.groups.reduce(
    (sum, group) => sum + group.toolIds.filter((id) => read.includes(id)).length,
    0,
  );
}

/** 按层顺序找下一个未读讲次；全读完则回到第一讲 */
export function nextUnreadInAtlas(atlas: SectionAtlas, read: readonly string[]): string {
  const ordered = atlas.groups.flatMap((group) => group.toolIds);
  return ordered.find((id) => !read.includes(id)) ?? ordered[0] ?? '';
}

export interface ToolContext {
  group: AtlasGroup;
  groupIndex: number;
  indexInGroup: number;
  tool: AtlasTool;
}

export function findToolContext(sectionId: string, toolId: string): ToolContext | null {
  const atlas = sectionAtlasOf(sectionId);
  if (!atlas) return null;
  const tool = atlas.tools.find((item) => item.toolId === toolId);
  if (!tool) return null;
  for (let groupIndex = 0; groupIndex < atlas.groups.length; groupIndex += 1) {
    const group = atlas.groups[groupIndex]!;
    const indexInGroup = group.toolIds.indexOf(toolId);
    if (indexInGroup >= 0) return { group, groupIndex, indexInGroup, tool };
  }
  return null;
}

export function sectionNameOf(sectionId: string): string {
  return sectionAtlasOf(sectionId)?.name ?? sectionId;
}

export function sectionOrdinalOf(sectionId: string): string {
  return sectionAtlasOf(sectionId)?.ordinal ?? '';
}

export function sectionLabelOf(sectionId: string): string {
  const atlas = sectionAtlasOf(sectionId);
  return atlas ? `${atlas.ordinal} ${atlas.name}` : sectionId;
}

export const ATLAS_GRAPH_STATS = {
  sections: 9,
  tools: 99,
  stones: FOUNDATION_STONES.length,
  supportLinks: FOUNDATION_STONES.reduce((sum, stone) => sum + stone.supports.length, 0),
  relationPairs: SECTION_RELATION_PAIRS.length,
  relationDirections: SECTION_RELATION_PAIRS.length * 2,
  bookendLinks: BOOKEND_SECTION_LINKS.length,
} as const;

/** 总图布局与移动列表共用的 9 板块顺序（不含 01） */
export const ATLAS_METHOD_SECTIONS = METHOD_SECTION_ORDER;

/** 供测试核对：九个板块都存在于统一 Atlas 索引里 */
export function allAtlasSections(): readonly SectionAtlas[] {
  return sectionAtlases();
}