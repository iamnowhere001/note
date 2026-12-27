/**
 * 认知地图的「解读」接缝（M43-01 / ADR-0028；ADR-0032 接入可选大模型）。
 * 默认只做本机确定性推演（不联网、不上传）；用户显式开启大模型增强并点击「用大模型解读」后，
 * 才把提示模板限定的片段发给所选服务，写回 `note.map.ai.<键>`，视图按 source 显示「大模型解读」并采用新名字。
 */
import { extractJsonObject } from '../ai/llm.ts';
import { markAnnotationNotice, readAnnotationNotice } from '../ai/annotationStore.ts';
import { richToPlain } from '../rich/richText.ts';
import { isRecord } from '../common/guards.ts';
import { hashText } from '../common/text.ts';
import type { CognitiveMap, MapNoteInput, MapRegion } from './cognitiveMap.ts';
import { regionPeers } from './cognitiveMap.ts';
import {
  MAP_AI_PROMPT,
  mapReadingEdge,
  mapReadingEdgePair,
  mapReadingLead,
  mapReadingRecent,
  mapReadingSingle,
  mapReadingSolo,
  mapRegionClusterIntro,
  mapRegionPeerSentence,
  mapRegionResidualIntro,
  mapRegionSoloSentence,
  mapRegionTagIntro,
} from '../../design/mapCopy.ts';

export type MapReadingSource = 'local' | 'llm';

export interface MapReading {
  text: string;
  source: MapReadingSource;
  model?: string;
}

export interface MapAiCache {
  reading?: string;
  names: Record<string, string>;
  /** 可以接着写的两条短建议（M104-10）；旧缓存没有这个字段，视图不显示该块 */
  next?: string[];
  model?: string;
}

export interface MapStorage {
  getItem(key: string): string | null;
  setItem?(key: string, value: string): void;
}

const AI_CACHE_PREFIX = 'note.map.ai.';
/** 地图解读提示词版本：改提示词时递增，旧解读自然失效（R7） */
export const MAP_PROMPT_VERSION = 'v1';
const READING_MAX = 600;
const NAME_MAX = 12;
const NEXT_MAX_ITEMS = 2;
const NEXT_ITEM_MAX = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

function defaultStorage(): MapStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** 高地年龄（整天向下取整；异常时钟按 0） */
export function mapAgeDays(createdAt: number, now: number): number {
  return Math.max(0, Math.floor((now - createdAt) / DAY_MS));
}

/** 本机地形解读：同输入同输出；一片高地时换一句说法 */
export function localMapReading(map: CognitiveMap, nameOf?: (region: MapRegion) => string): string {
  if (map.regions.length === 0) return '';
  const label = (r: MapRegion) => nameOf?.(r) ?? r.name;
  const largest = map.regions.find((r) => r.id === map.highlights.largestId) ?? map.regions[0]!;
  const recent = map.regions.find((r) => r.id === map.highlights.recentId) ?? null;
  if (map.regions.length === 1) return mapReadingSingle(label(largest), largest.count, largest.recentCount);
  const parts = [
    mapReadingLead(map.total, map.regions.length, label(largest), largest.count, Math.round(largest.share * 100)),
  ];
  const strongest = map.highlights.strongestEdge;
  if (strongest) {
    const a = map.regions.find((r) => r.id === strongest.a);
    const b = map.regions.find((r) => r.id === strongest.b);
    if (a && b) {
      if (a.id === largest.id) parts.push(mapReadingEdge(label(b), strongest.percent));
      else if (b.id === largest.id) parts.push(mapReadingEdge(label(a), strongest.percent));
      else parts.push(mapReadingEdgePair(label(a), label(b), strongest.percent));
    } else {
      parts.push(mapReadingSolo());
    }
  } else {
    parts.push(mapReadingSolo());
  }
  if (recent && recent.id !== largest.id && recent.recentCount > 0) {
    parts.push(mapReadingRecent(label(recent), recent.recentCount));
  } else if (largest.recentCount > 0) {
    parts.push(mapReadingRecent(label(largest), largest.recentCount));
  }
  return parts.join('');
}

/** 单片的看：按区域类型说清楚它怎么来的、最近怎样、和谁相连 */
export function localRegionReading(
  region: MapRegion,
  map: CognitiveMap,
  now: number,
  nameOf?: (region: MapRegion) => string,
): string {
  const ageDays = mapAgeDays(region.oldestAt, now);
  let intro: string;
  if (region.kind === 'tag') intro = mapRegionTagIntro(region.tagName ?? region.name, region.count, ageDays, region.recentCount);
  else if (region.kind === 'cluster') intro = mapRegionClusterIntro(region.count, ageDays, region.recentCount);
  else intro = mapRegionResidualIntro(region.count);
  const top = regionPeers(map, region.id)[0];
  const link = top ? mapRegionPeerSentence(nameOf?.(top.region) ?? top.region.name, top.edge.percent) : mapRegionSoloSentence();
  return `${intro}${link}`;
}

/** 缓存键：笔记总量、高地与牵引不变，解读缓存就命中 */
export function mapCacheKey(map: CognitiveMap): string {
  const parts: string[] = [`t${map.total}`];
  for (const r of map.regions) parts.push(`${r.id}:${r.count}:${r.oldestAt}:${r.newestAt}`);
  for (const e of map.edges) parts.push(`${e.a}>${e.b}:${e.percent}`);
  return hashText(parts.join('|')).toString(36);
}

export function mapAiCacheKey(map: CognitiveMap, promptVersion: string = MAP_PROMPT_VERSION): string {
  return `${AI_CACHE_PREFIX}${promptVersion}.${mapCacheKey(map)}`;
}

/** 校验并归一模型返回的命名/解读结构：只认合法区域 id、名字 ≤12 字、解读 ≤600 字；空结果返回 null */
export function parseLlmMapPayload(
  parsed: unknown,
  map: CognitiveMap,
  fallbackModel: string | null = null,
): MapAiCache | null {
  if (!isRecord(parsed)) return null;
  const obj = parsed;
  const names: Record<string, string> = {};
  const validIds = new Set(map.regions.map((r) => r.id));
  if (isRecord(obj.names)) {
    for (const [id, value] of Object.entries(obj.names)) {
      if (!validIds.has(id) || typeof value !== 'string') continue;
      const name = value.trim();
      if (name.length === 0 || name.length > NAME_MAX) continue;
      names[id] = name;
    }
  }
  const readingText = typeof obj.reading === 'string' ? obj.reading.trim() : '';
  const reading = readingText.length > 0 && readingText.length <= READING_MAX ? readingText : undefined;
  const next = cleanMapNext(obj.next);
  const rawModel = typeof obj.model === 'string' && obj.model.trim().length > 0 ? obj.model.trim() : fallbackModel?.trim();
  const model = rawModel && rawModel.length > 0 ? rawModel : undefined;
  if (!reading && Object.keys(names).length === 0) return null;
  const base: MapAiCache = { reading, names, ...(next ? { next } : {}) };
  return model ? { ...base, model } : base;
}

/** 「可以接着写」是可选字段：只收 1–2 条、每条 ≤30 字的短建议；缺失或全不合法时不返回该字段（兼容旧缓存） */
function cleanMapNext(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const text = item
      .replace(/^\s*(?:[-*•]|\d+[.、)）]|接着写\s*[：:])\s*/, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (text.length === 0 || text.length > NEXT_ITEM_MAX || out.includes(text)) continue;
    out.push(text);
    if (out.length >= NEXT_MAX_ITEMS) break;
  }
  return out.length > 0 ? out : undefined;
}

/** 解析模型原始输出文本（可含 ```json 包裹或前后说明）：提取 JSON 对象后按地图校验 */
export function parseLlmMapResponse(text: string, map: CognitiveMap, fallbackModel: string | null = null): MapAiCache | null {
  return parseLlmMapPayload(extractJsonObject(text), map, fallbackModel);
}

/** 写入大模型命名/解读缓存（ADR-0032）：结构不合法拒绝写入并返回 null；存储异常时仍返回本次结果 */
export function writeLlmMap(
  map: CognitiveMap,
  cache: MapAiCache,
  storage: MapStorage | null = defaultStorage(),
): MapAiCache | null {
  const valid = parseLlmMapPayload(cache, map);
  if (!valid) return null;
  try {
    storage?.setItem?.(
      mapAiCacheKey(map),
      JSON.stringify({
        reading: valid.reading,
        names: valid.names,
        ...(valid.next ? { next: valid.next } : {}),
        model: valid.model,
        at: Date.now(),
      }),
    );
  } catch {
    // 缓存写入失败不影响本次结果展示
  }
  return valid;
}

/** 读取大模型写回的命名/解读；结构不合法或存储异常一律返回 null（回落本机推演） */
export function readLlmMap(map: CognitiveMap, storage: MapStorage | null = defaultStorage()): MapAiCache | null {
  try {
    const raw = storage?.getItem(mapAiCacheKey(map)) ?? null;
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return parseLlmMapPayload(parsed, map);
  } catch {
    return null;
  }
}

/** 视图展示名：大模型给了合法名字就用它，否则用本机命名 */
export function regionDisplayName(region: MapRegion, ai: MapAiCache | null): string {
  return ai?.names[region.id] ?? region.name;
}

/** 地形解读：优先大模型缓存，否则本机推演 */
export function mapReadingFor(map: CognitiveMap, ai: MapAiCache | null): MapReading {
  if (ai?.reading) return ai.model ? { text: ai.reading, source: 'llm', model: ai.model } : { text: ai.reading, source: 'llm' };
  const renamed = ai && Object.keys(ai.names).length > 0;
  return { text: localMapReading(map, renamed ? (r) => regionDisplayName(r, ai) : undefined), source: 'local' };
}

export interface MapPrompt {
  system: string;
  user: string;
}

/** 接入大模型时的请求模板（纯函数、可单测；本版本不发送任何请求）；snippets 只放少量代表笔记摘录 */
export function buildMapPrompt(map: CognitiveMap, snippets: ReadonlyMap<string, string>): MapPrompt {
  const lines: string[] = [`${MAP_AI_PROMPT.regionsLabel}（共 ${map.total} ${MAP_AI_PROMPT.countSuffix}）：`];
  for (const r of map.regions) {
    const clues = r.clues.length > 0 ? `，${MAP_AI_PROMPT.clueLabel}：${r.clues.join('、')}` : '';
    lines.push(`- [${r.id}] ${r.name}（${r.count} ${MAP_AI_PROMPT.countSuffix}${clues}）`);
    const sampleId = r.sampleIds[0];
    const snippet = sampleId ? snippets.get(sampleId) : undefined;
    if (snippet) {
      const cut = snippet.trim().slice(0, MAP_AI_PROMPT.snippetMax);
      if (cut.length > 0) lines.push(`  ${MAP_AI_PROMPT.samplesLabel}：${cut}`);
    }
  }
  if (map.edges.length > 0) {
    lines.push('', `${MAP_AI_PROMPT.edgesLabel}：`);
    for (const e of map.edges) lines.push(`- ${e.a} ↔ ${e.b}（${e.percent}%${e.clues.length > 0 ? `，${e.clues.join('、')}` : ''}）`);
  }
  return { system: MAP_AI_PROMPT.system, user: lines.join('\n') };
}
/** 地图解读首次发送预览标记（每设备一次）：与其它 AI 任务同一套 localStorage 约定（M131-01） */
export const MAP_NOTICE_KEY = 'note.llm.notice.map.v1';

export function mapNoticeSeen(storage: MapStorage | null = defaultStorage()): boolean {
  return readAnnotationNotice(storage, MAP_NOTICE_KEY);
}

export function markMapNoticeSeen(storage: MapStorage | null = defaultStorage()): void {
  markAnnotationNotice(storage, MAP_NOTICE_KEY);
}

/** 收集地图解读要发送的代表笔记摘录：每片高地取 sampleIds[0]，与 buildMapPrompt 的截断规则一致 */
export function collectMapSnippets(
  map: CognitiveMap,
  notesById: ReadonlyMap<string, MapNoteInput>,
): Map<string, string> {
  const out = new Map<string, string>();
  for (const region of map.regions) {
    const id = region.sampleIds[0];
    const note = id ? notesById.get(id) : undefined;
    if (id && note) out.set(id, richToPlain(note.content));
  }
  return out;
}

export interface MapSendSummary {
  regions: number;
  samples: number;
  chars: number;
}

/** 首次发送预览的规模摘要：高地片数、实际带出的摘录段数与提示词里用户消息的约字数 */
export function mapSendSummary(map: CognitiveMap, snippets: ReadonlyMap<string, string>): MapSendSummary {
  let samples = 0;
  for (const region of map.regions) {
    const id = region.sampleIds[0];
    const snippet = id ? snippets.get(id) : undefined;
    if (snippet && snippet.trim().slice(0, MAP_AI_PROMPT.snippetMax).length > 0) samples += 1;
  }
  return { regions: map.regions.length, samples, chars: buildMapPrompt(map, snippets).user.length };
}
