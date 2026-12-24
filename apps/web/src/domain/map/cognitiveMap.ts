/**
 * 认知地图（M43-01 / ADR-0028）：把全部笔记汇成一片可读的认知地形。
 * 纯函数、确定性、本机计算：顶层标签高地 + 未打标笔记的内容聚类；
 * 高地之间的牵引来自共现标签、区域向量中心与共享线索词；不联网、不调用任何模型。
 */
import { embedText, parseTags } from '@note/core';
import { splitCardTags } from '../notes/view.ts';
import { richToPlain } from '../rich/richText.ts';
import { addTermCounts, extractTerms, pickClues } from './mapTerms.ts';
import { clusterRegionName, uniqueRegionName } from './mapNames.ts';
import { buildEdges, dotVec, layoutRegions, normalizeVec, sumVec, type EdgeRegionInput } from './mapLayout.ts';
import {
  MAP_DEFAULTS,
  type BuildMapOptions,
  type CognitiveMap,
  type MapEdge,
  type MapNoteInput,
  type MapRegion,
  type RegionKind,
} from './mapTypes.ts';

export type {
  BuildMapOptions,
  CognitiveMap,
  MapEdge,
  MapHighlights,
  MapNoteInput,
  MapRegion,
  RegionKind,
} from './mapTypes.ts';
export { MAP_HEIGHT, MAP_WIDTH } from './mapTypes.ts';
export { sharedMapTerms } from './mapTerms.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

interface TagInfo {
  key: string;
  name: string;
  count: number;
}

interface Profile {
  note: MapNoteInput;
  vec: Float32Array;
  topTags: TagInfo[];
  tagKeys: string[];
  plain: string;
}

interface Draft {
  id: string;
  kind: RegionKind;
  name: string;
  tagKey: string | null;
  tagName: string | null;
  profiles: Profile[];
  excludedTerms: Set<string>;
}

function topLevelTags(content: string): TagInfo[] {
  const out: TagInfo[] = [];
  const seen = new Set<string>();
  for (const tag of parseTags(content)) {
    const key = tag.key.split('/')[0] ?? '';
    const name = tag.name.split('/')[0] ?? '';
    if (!key || !name || seen.has(key)) continue;
    seen.add(key);
    out.push({ key, name, count: 0 });
  }
  return out;
}

function tagExclusions(names: readonly string[]): Set<string> {
  const excluded = new Set<string>();
  for (const name of names) {
    for (const seg of name.split('/')) if (seg.trim().length >= 2) excluded.add(seg.trim().toLowerCase());
  }
  return excluded;
}

function buildProfiles(notes: readonly MapNoteInput[]): Profile[] {
  const profiles: Profile[] = [];
  for (const note of notes) {
    const split = splitCardTags(note.content);
    const plain = richToPlain(split.body).replace(/\s+/g, ' ').trim();
    profiles.push({
      note,
      vec: embedText(note.content),
      topTags: topLevelTags(note.content),
      tagKeys: [],
      plain,
    });
  }
  return profiles;
}

function selectTagRegions(profiles: readonly Profile[], opts: Required<BuildMapOptions>): TagInfo[] {
  const counts = new Map<string, TagInfo>();
  for (const p of profiles) {
    for (const tag of p.topTags) {
      const cur = counts.get(tag.key);
      if (cur) cur.count += 1;
      else counts.set(tag.key, { key: tag.key, name: tag.name, count: 1 });
    }
  }
  const ranked = [...counts.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN') || a.key.localeCompare(b.key),
  );
  // 预留一个名额给「零星随记」，避免标签占满后剩余笔记无处安放
  const cap = Math.min(opts.maxTagRegions, Math.max(1, opts.maxRegions - 1));
  const selected = ranked.filter((t) => t.count >= 2).slice(0, cap);
  // 小数据集里很多标签只写过一次：仍让它们各自成丘，地形才有起伏可看
  if (selected.length < 3) {
    for (const tag of ranked) {
      if (selected.length >= Math.min(6, cap)) break;
      if (!selected.includes(tag)) selected.push(tag);
    }
  }
  return selected;
}

function assignTagRegions(
  profiles: readonly Profile[],
  tagRegions: readonly TagInfo[],
  opts: Required<BuildMapOptions>,
): { drafts: Draft[]; late: Profile[]; coCounts: Map<string, number> } {
  const byKey = new Map<string, Draft>();
  const drafts: Draft[] = [];
  for (const tag of tagRegions) {
    const draft: Draft = {
      id: `tag:${tag.key}`,
      kind: 'tag',
      name: tag.name,
      tagKey: tag.key,
      tagName: tag.name,
      profiles: [],
      excludedTerms: tagExclusions([tag.name]),
    };
    byKey.set(tag.key, draft);
    drafts.push(draft);
  }
  const selectedKeys = new Set(tagRegions.map((t) => t.key));
  const coCounts = new Map<string, number>();
  const unassigned: Profile[] = [];
  for (const p of profiles) {
    p.tagKeys = p.topTags.map((t) => t.key).filter((key) => selectedKeys.has(key));
    for (let i = 0; i < p.tagKeys.length; i += 1) {
      for (let j = i + 1; j < p.tagKeys.length; j += 1) {
        const pair = [p.tagKeys[i]!, p.tagKeys[j]!].sort().join('|');
        coCounts.set(pair, (coCounts.get(pair) ?? 0) + 1);
      }
    }
    const primary = p.topTags.find((t) => byKey.has(t.key));
    if (primary) byKey.get(primary.key)!.profiles.push(p);
    else unassigned.push(p);
  }
  if (tagRegions.length === 0) return { drafts, late: unassigned, coCounts };

  const centroids = new Map<string, Float32Array>();
  for (const draft of drafts) {
    const vecs = draft.profiles.map((p) => p.vec);
    centroids.set(draft.id, vecs.length > 0 ? normalizeVec(sumVec(vecs)) : new Float32Array(0));
  }
  const late: Profile[] = [];
  for (const p of unassigned) {
    let best: { draft: Draft; score: number } | null = null;
    for (const draft of drafts) {
      const centroid = centroids.get(draft.id);
      if (!centroid || centroid.length === 0) continue;
      const score = dotVec(p.vec, centroid);
      if (!best || score > best.score) best = { draft, score };
    }
    if (best && best.score >= opts.assignMin) best.draft.profiles.push(p);
    else late.push(p);
  }
  return { drafts, late, coCounts };
}

interface Cluster {
  members: Profile[];
  sum: Float32Array;
  centroid: Float32Array;
}

function clusterLate(late: readonly Profile[], opts: Required<BuildMapOptions>): Profile[][] {
  const ordered = [...late].sort((a, b) => a.note.createdAt - b.note.createdAt || a.note.id.localeCompare(b.note.id));
  const clusters: Cluster[] = [];
  for (const p of ordered) {
    let best: { cluster: Cluster; score: number } | null = null;
    for (const cluster of clusters) {
      const score = dotVec(p.vec, cluster.centroid);
      if (!best || score > best.score) best = { cluster, score };
    }
    if (best && best.score >= opts.clusterMin) {
      best.cluster.members.push(p);
      best.cluster.sum = sumVec([best.cluster.sum, p.vec]);
      best.cluster.centroid = normalizeVec(best.cluster.sum);
    } else {
      const sum = sumVec([p.vec]);
      clusters.push({ members: [p], sum, centroid: normalizeVec(sum) });
    }
  }
  clusters.sort(
    (a, b) => b.members.length - a.members.length || a.members[0]!.note.createdAt - b.members[0]!.note.createdAt,
  );
  const cap = Math.max(0, opts.maxClusters);
  return clusters.slice(0, cap).map((c) => c.members);
}

function createDrafts(
  profiles: readonly Profile[],
  tagRegions: readonly TagInfo[],
  drafts: Draft[],
  clusters: Profile[][],
  opts: Required<BuildMapOptions>,
): Draft[] {
  const tagAssigned = new Set<string>();
  for (const draft of drafts) for (const p of draft.profiles) tagAssigned.add(p.note.id);
  // 总高地硬上限：优先保留张数更多的内容簇，超出名额的最小簇并入「零星随记」（笔记一张不丢）
  let keptClusters = clusters.slice();
  while (keptClusters.length > 0) {
    const clusterIds = new Set<string>();
    for (const members of keptClusters) for (const p of members) clusterIds.add(p.note.id);
    const hasResidual = profiles.some((p) => !tagAssigned.has(p.note.id) && !clusterIds.has(p.note.id));
    const total = drafts.length + keptClusters.length + (hasResidual ? 1 : 0);
    if (total <= opts.maxRegions) break;
    keptClusters.pop();
  }
  const assigned = new Set(tagAssigned);
  for (const members of keptClusters) for (const p of members) assigned.add(p.note.id);
  const all = [...drafts];
  for (const members of keptClusters) {
    all.push({
      id: `cluster:${members[0]!.note.id}`,
      kind: 'cluster',
      name: '',
      tagKey: null,
      tagName: null,
      profiles: members,
      excludedTerms: new Set<string>(),
    });
  }
  const residual = profiles.filter((p) => !assigned.has(p.note.id));
  if (residual.length > 0) {
    if (all.length < opts.maxRegions || drafts.length === 0) {
      all.push({
        id: 'residual',
        kind: 'residual',
        name: '零星随记',
        tagKey: null,
        tagName: null,
        profiles: residual,
        excludedTerms: tagExclusions(tagRegions.map((t) => t.name)),
      });
    } else {
      drafts[drafts.length - 1]!.profiles.push(...residual);
    }
  }
  return all;
}

interface BuiltRegion {
  region: MapRegion;
  centroid: Float32Array;
  input: EdgeRegionInput;
}

function regionFromDraft(
  draft: Draft,
  termsByNote: ReadonlyMap<string, string[]>,
  globalTerms: ReadonlyMap<string, number>,
  total: number,
  recentCutoff: number,
  usedNames: Set<string>,
): BuiltRegion {
  const regionTerms = new Map<string, number>();
  for (const p of draft.profiles) addTermCounts(regionTerms, termsByNote.get(p.note.id) ?? []);
  const clues = pickClues(regionTerms, globalTerms, draft.profiles.length, total, draft.excludedTerms, 4);
  const sorted = [...draft.profiles].sort(
    (a, b) => b.note.createdAt - a.note.createdAt || a.note.id.localeCompare(b.note.id),
  );
  let name: string;
  if (draft.kind === 'cluster') {
    name = uniqueRegionName(clusterRegionName(sorted[0]?.plain ?? '', clues, draft.profiles.length), usedNames);
  } else if (draft.kind === 'residual') {
    name = uniqueRegionName(draft.name, usedNames);
  } else {
    name = draft.name;
    usedNames.add(name);
  }
  const centroid = normalizeVec(sumVec(sorted.map((p) => p.vec)));
  const ranked = sorted
    .map((p) => ({ id: p.note.id, score: dotVec(p.vec, centroid), createdAt: p.note.createdAt }))
    .sort((a, b) => b.score - a.score || b.createdAt - a.createdAt || a.id.localeCompare(b.id));
  let oldestAt = Infinity;
  let newestAt = -Infinity;
  let recentCount = 0;
  for (const p of sorted) {
    oldestAt = Math.min(oldestAt, p.note.createdAt);
    newestAt = Math.max(newestAt, p.note.createdAt);
    if (p.note.createdAt >= recentCutoff) recentCount += 1;
  }
  const noteIds = sorted.map((p) => p.note.id);
  const region: MapRegion = {
    id: draft.id,
    kind: draft.kind,
    name,
    tagKey: draft.tagKey,
    tagName: draft.tagName,
    noteIds,
    sampleIds: ranked.slice(0, 3).map((r) => r.id),
    pivotId: ranked[0]?.id ?? noteIds[0]!,
    count: sorted.length,
    share: sorted.length / total,
    oldestAt,
    newestAt,
    recentCount,
    clues,
    x: 0,
    y: 0,
    radius: 64,
    height: 0.5,
  };
  const topTerms = pickClues(regionTerms, globalTerms, draft.profiles.length, total, draft.excludedTerms, 10);
  return {
    region,
    centroid,
    input: { id: draft.id, kind: draft.kind, tagKey: draft.tagKey, tagName: draft.tagName, centroid, topTerms },
  };
}

function pickHighlights(regions: readonly MapRegion[], edges: readonly MapEdge[]): CognitiveMap['highlights'] {
  let largestId: string | null = null;
  let oldestId: string | null = null;
  let oldest = Infinity;
  let recent: MapRegion | null = null;
  for (const r of regions) {
    if (largestId === null) largestId = r.id;
    if (r.oldestAt < oldest) {
      oldest = r.oldestAt;
      oldestId = r.id;
    }
    if (r.recentCount > 0) {
      if (!recent || r.recentCount > recent.recentCount || (r.recentCount === recent.recentCount && r.newestAt > recent.newestAt)) {
        recent = r;
      }
    }
  }
  if (recent === null && regions.length > 0) recent = regions.reduce((a, b) => (b.newestAt > a.newestAt ? b : a));
  return { largestId, oldestId, recentId: recent?.id ?? null, strongestEdge: edges[0] ?? null };
}

export function emptyCognitiveMap(): CognitiveMap {
  return {
    total: 0,
    regions: [],
    edges: [],
    highlights: { largestId: null, oldestId: null, recentId: null, strongestEdge: null },
    maxCount: 0,
  };
}

/**
 * 从全部可见笔记构建认知地图。
 * 输入顺序不影响结果（内部有稳定排序）；同一份笔记与 `now` 永远得到同一张地形。
 */
export function buildCognitiveMap(
  notes: readonly MapNoteInput[],
  now: number,
  options: BuildMapOptions = {},
): CognitiveMap {
  const opts: Required<BuildMapOptions> = { ...MAP_DEFAULTS, ...options };
  const clean = notes
    .filter((note) => note.deletedAt == null)
    .slice()
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  if (clean.length === 0) return emptyCognitiveMap();
  const profiles = buildProfiles(clean);
  const tagRegions = selectTagRegions(profiles, opts);
  const { drafts, late, coCounts } = assignTagRegions(profiles, tagRegions, opts);
  const clusters = clusterLate(late, opts);
  const draftList = createDrafts(profiles, tagRegions, drafts, clusters, opts);

  // 线索词：每张笔记只贡献一次文档频次（区域频次与全局频次）
  const globalTerms = new Map<string, number>();
  const termsByNote = new Map<string, string[]>();
  for (const p of profiles) {
    const terms = extractTerms(p.plain);
    termsByNote.set(p.note.id, terms);
    addTermCounts(globalTerms, terms);
  }

  const recentCutoff = now - opts.recentDays * DAY_MS;
  const total = profiles.length;
  const built: BuiltRegion[] = [];
  const usedNames = new Set<string>();
  for (const draft of draftList) {
    if (draft.profiles.length === 0) continue;
    built.push(regionFromDraft(draft, termsByNote, globalTerms, total, recentCutoff, usedNames));
  }
  built.sort(
    (a, b) =>
      b.region.count - a.region.count ||
      a.region.oldestAt - b.region.oldestAt ||
      a.region.id.localeCompare(b.region.id),
  );
  const maxCount = built[0]?.region.count ?? 0;
  for (const { region } of built) {
    const ratio = maxCount > 0 ? Math.sqrt(region.count / maxCount) : 0.5;
    region.radius = 62 + 58 * ratio;
    region.height = 0.42 + 0.58 * ratio;
  }
  const regions = built.map((b) => b.region);
  const edges = buildEdges(built.map((b) => b.input), coCounts);
  layoutRegions(regions, edges);
  return { total, regions, edges, highlights: pickHighlights(regions, edges), maxCount };
}

/** 某片高地的相连高地，按牵引强度降序 */
export function regionPeers(
  map: CognitiveMap,
  regionId: string,
): Array<{ region: MapRegion; edge: MapEdge; peerId: string }> {
  const byId = new Map(map.regions.map((r) => [r.id, r]));
  const out: Array<{ region: MapRegion; edge: MapEdge; peerId: string }> = [];
  for (const edge of map.edges) {
    const peerId = edge.a === regionId ? edge.b : edge.b === regionId ? edge.a : null;
    if (peerId === null) continue;
    const peer = byId.get(peerId);
    if (peer) out.push({ region: peer, edge, peerId: peer.id });
  }
  return out.sort((a, b) => b.edge.weight - a.edge.weight);
}

/** 地图笔记 id → 所属区域 id（用于面板与高亮） */
export function noteRegionIndex(map: CognitiveMap): Map<string, string> {
  const index = new Map<string, string>();
  for (const region of map.regions) for (const id of region.noteIds) index.set(id, region.id);
  return index;
}