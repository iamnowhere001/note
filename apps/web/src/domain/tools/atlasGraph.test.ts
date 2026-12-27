/** 九板块关系图、基石托举与书挡路由的单一事实来源守卫。 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ATLAS_GRAPH_STATS,
  ATLAS_SECTION_IDS,
  atlasLayerNames,
  bookendLinksOf,
  findToolContext,
  foundationSupportOf,
  layerName,
  nextUnreadInAtlas,
  sectionConnections,
  sectionRelationCounts,
  sectionsSupportedByFoundation,
  supportersOfStone,
} from './atlasGraph.ts';
import { BOOKEND_SECTION_LINKS, bookendChapter, chapterSectionReasons, type BookendKind } from './atlas/bookends.ts';
import { SECTION_RELATION_PAIRS } from './atlas/relations.ts';
import { parseAtlasRoute, atlasOverviewHash, bookendHash } from './atlasRoutes.ts';
import { sectionAtlasOf } from './sectionAtlas.ts';

const catalog = JSON.parse(readFileSync(join(import.meta.dirname, '../../../public/tools/catalog.json'), 'utf8')) as {
  sections: { id: string; tools: { id: string }[] }[];
};
const ALL_TOOL_IDS = new Set(catalog.sections.flatMap((section) => section.tools.map((tool) => tool.id)));

describe('九板块关系图与基石托举', () => {
  it('九板块统一注册；8 个方法板块共 16 对互接，每对双向都有理由，不补成完全图', () => {
    expect(ATLAS_SECTION_IDS).toEqual(['worldview', 'growth', 'decision', 'learning', 'money', 'society', 'leader', 'evolution', 'meta']);
    expect(SECTION_RELATION_PAIRS).toHaveLength(16);
    expect(ATLAS_GRAPH_STATS.relationDirections).toBe(32);
    const seen = new Set<string>();
    for (const pair of SECTION_RELATION_PAIRS) {
      expect(pair.a).not.toBe(pair.b);
      expect(pair.a).not.toBe('worldview');
      expect(pair.b).not.toBe('worldview');
      expect(pair.aToB.length, `${pair.a}→${pair.b}`).toBeGreaterThan(8);
      expect(pair.bToA.length, `${pair.b}→${pair.a}`).toBeGreaterThan(8);
      const key = [pair.a, pair.b].sort().join('|');
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
    // 原 7 对单向关系补出的反向视角已进入同一张表
    for (const [from, to] of [
      ['decision', 'growth'],
      ['evolution', 'decision'],
      ['growth', 'learning'],
      ['decision', 'learning'],
      ['decision', 'meta'],
      ['society', 'meta'],
      ['leader', 'evolution'],
    ] as const) {
      const connection = sectionConnections(from).find((item) => item.sectionId === to);
      expect(connection, `${from}→${to}`).toBeDefined();
      expect(connection!.outReason.length).toBeGreaterThan(8);
      expect(connection!.inReason.length).toBeGreaterThan(8);
    }
    // 没有连接的板块保持留白（例如决策判断与参与者）
    expect(sectionConnections('decision').some((item) => item.sectionId === 'society')).toBe(false);
    expect(sectionRelationCounts('growth')).toEqual({ out: 4, in: 4, pairs: 4 });
    expect(sectionRelationCounts('decision').pairs).toBe(6);
    expect(sectionRelationCounts('learning').pairs).toBe(3);
    expect(sectionConnections('worldview')).toEqual([]);
  });

  it('01 托起 8 个板块共 24 条，来自 foundation.supports；02–09 各自踩 2–4 块基石', () => {
    expect(ATLAS_GRAPH_STATS.supportLinks).toBe(24);
    const supportGroups = sectionsSupportedByFoundation();
    expect(supportGroups).toHaveLength(8);
    expect(supportGroups.map((group) => group.ordinal)).toEqual(['02', '03', '04', '05', '06', '07', '08', '09']);
    expect(supportGroups.find((group) => group.sectionId === 'growth')?.stones.map((stone) => stone.stoneId)).toEqual([
      '002',
      '003',
      '005',
      '006',
    ]);
    expect(supportersOfStone('001').map((item) => item.ordinal)).toEqual(['04', '06', '07', '09']);
    for (const section of ATLAS_SECTION_IDS.slice(1)) {
      const grounds = foundationSupportOf(section);
      expect(grounds.length, section).toBeGreaterThanOrEqual(2);
      for (const ground of grounds) {
        expect(ground.stoneId).toMatch(/^00[1-6]$/);
        expect(ground.reason.length).toBeGreaterThan(8);
      }
    }
  });

  it('层名可压成短标签，阅读页能反查讲次所在层与位置', () => {
    expect(layerName('第一层 · 动力（引擎）')).toBe('动力');
    expect(layerName('第一层 · 怎么长出来')).toBe('怎么长出来');
    expect(atlasLayerNames(sectionAtlasOf('growth')!)).toEqual(['动力', '积累', '位置', '探索']);
    const context = findToolContext('growth', '017');
    expect(context?.groupIndex).toBe(0);
    expect(context?.indexInGroup).toBe(0);
    expect(context?.group.key).toBe('engine');
    expect(findToolContext('growth', '999')).toBeNull();
    expect(nextUnreadInAtlas(sectionAtlasOf('growth')!, ['017', '010'])).toBe('011');
  });
});

describe('卷首 / 尾声关联与路由', () => {
  const SOURCE_DIR = join(import.meta.dirname, '../../../../../scripts/tools-content/bookends');

  it.each<BookendKind>(['preface', 'epilogue'])('%s 章节结构完整，每章有板块关联与有效讲次，引文来自原文', (kind) => {
    const source = readFileSync(join(SOURCE_DIR, `${kind}.md`), 'utf8');
    const atlas = parseAtlasRoute(kind === 'preface' ? 'atlas/preface' : 'atlas/epilogue');
    expect(atlas).toEqual({ kind: 'bookend', bookend: kind, chapter: null });
    const chapters = kind === 'preface' ? 4 : 5;
    const bookend = bookendChapter(kind, null);
    expect(bookend.no).toBe(1);
    // 遍历全部章节（通过 hash 与 chapterSectionReasons 断言）
    let count = 0;
    for (const chapterKey of kind === 'preface' ? ['why', 'system', 'nine', 'mahayana'] : ['no-reward', 'explore-generate', 'three-tests', 'byproducts', 'narrative']) {
      const chapter = bookendChapter(kind, chapterKey);
      count += 1;
      expect(chapter.key).toBe(chapterKey);
      expect(chapter.no).toBe(count);
      expect(chapter.quote.length).toBeGreaterThan(6);
      expect(source.includes(chapter.quote), `${kind}/${chapter.key}`).toBe(true);
      expect(chapter.paragraphs.length).toBeGreaterThanOrEqual(2);
      for (const toolId of chapter.toolIds) expect(ALL_TOOL_IDS.has(toolId), `${kind}/${chapter.key}/${toolId}`).toBe(true);
      const linked = chapterSectionReasons(kind, chapter);
      expect(linked.length, `${kind}/${chapter.key}`).toBeGreaterThanOrEqual(1);
      for (const item of linked) expect(item.reason.length, `${kind}/${chapter.key}/${item.sectionId}`).toBeGreaterThan(8);
    }
    expect(count).toBe(chapters);
  });

  it('九板块 × 两篇书挡总表覆盖全部板块；两端共用同一份理由', () => {
    expect(BOOKEND_SECTION_LINKS).toHaveLength(9);
    expect(BOOKEND_SECTION_LINKS.map((link) => link.sectionId)).toEqual(ATLAS_SECTION_IDS);
    for (const link of BOOKEND_SECTION_LINKS) {
      expect(link.preface.reason.length).toBeGreaterThan(12);
      expect(link.epilogue.reason.length).toBeGreaterThan(12);
      const refs = bookendLinksOf(link.sectionId);
      expect(refs.map((ref) => ref.kind)).toEqual(['preface', 'epilogue']);
      expect(refs[0]!.reason).toBe(link.preface.reason);
      expect(refs[1]!.reason).toBe(link.epilogue.reason);
      const preface = bookendChapter('preface', link.preface.chapterKey);
      expect(preface.key).toBe(link.preface.chapterKey);
      const epilogue = bookendChapter('epilogue', link.epilogue.chapterKey);
      expect(epilogue.key).toBe(link.epilogue.chapterKey);
    }
  });

  it('总图与书挡路由：atlas 总图、preface/epilogue 章节点与非法章节回落首章', () => {
    expect(parseAtlasRoute('atlas')).toEqual({ kind: 'overview' });
    expect(parseAtlasRoute('atlas/preface')).toEqual({ kind: 'bookend', bookend: 'preface', chapter: null });
    expect(parseAtlasRoute('atlas/preface/system')).toEqual({ kind: 'bookend', bookend: 'preface', chapter: 'system' });
    expect(parseAtlasRoute('atlas/epilogue/three-tests')).toEqual({ kind: 'bookend', bookend: 'epilogue', chapter: 'three-tests' });
    expect(parseAtlasRoute('atlas/preface/nope')).toEqual({ kind: 'bookend', bookend: 'preface', chapter: null });
    expect(parseAtlasRoute('atlas/other')).toBeNull();
    expect(parseAtlasRoute('deep/growth')).toBeNull();
    expect(parseAtlasRoute(null)).toBeNull();
    expect(atlasOverviewHash()).toBe('#/learn/atlas');
    expect(bookendHash('preface')).toBe('#/learn/atlas/preface');
    expect(bookendHash('preface', 'system')).toBe('#/learn/atlas/preface/system');
    expect(bookendHash('epilogue', 'nope')).toBe('#/learn/atlas/epilogue');
  });
});