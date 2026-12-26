/**
 * 设置 › 智能 ·「大模型试一试」校样台的纯逻辑（M104-03）：示例素材、三种来源到四个已注册任务的输入组装
 * 与上下文摘要。不联网、不读存储、不写缓存；真正发送由 api/llm.ts 的 runLlmTask（debug 模式）负责。
 */
import { parseTags } from '@note/core';
import type { AnnotationInput } from './annotation.ts';
import {
  selectWeeklyCardSnippets,
  WEEKLY_ANNOTATION_MAX_CARDS,
  type WeeklyAnnotationCard,
  type WeeklyAnnotationInput,
} from './weeklyAnnotation.ts';
import type { WeeklyPageInput } from './weeklyPage.ts';
import { llmTaskSpec, type LlmPrompt, type LlmTaskId, type LlmTaskInput, type MapInsightInput } from './taskRegistry.ts';
import type { DocSelectionInput } from '../docs/ai/selectionAsk.ts';
import type { DocDigestInput } from '../docs/ai/digest.ts';
import { pickTopChunks, splitDocChunks } from '../docs/ai/docChunks.ts';
import { toQaChunks, type DocQaInput } from '../docs/ai/docQa.ts';
import type { DocPolishInput } from '../docs/ai/polish.ts';
import { buildCognitiveMap } from '../map/cognitiveMap.ts';
import { findRelatedMatches } from '../notes/related.ts';
import { buildRelatedCandidates, type RelatedPickInput } from './relatedPick.ts';
import type { TagSuggestInput } from './tagSuggest.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

export const PLAYGROUND_CUSTOM_ID = 'playground-custom';
/** 「我的笔记」候选池：最近 30 条（设置页只读展示） */
export const PLAYGROUND_MINE_LIMIT = 30;

export type PlaygroundSource = 'sample' | 'mine' | 'custom';
export type PlaygroundSampleId = 'reading' | 'product' | 'life';

export interface PlaygroundNote {
  id: string;
  content: string;
  createdAt: number;
  tags?: readonly string[];
}

export interface PlaygroundMaterial {
  source: PlaygroundSource;
  primary: PlaygroundNote;
  /** 同一批可用笔记：示例三张 / 最近笔记 / 自己写只有一条 */
  pool: readonly PlaygroundNote[];
  now: number;
}

export interface PlaygroundSample {
  id: PlaygroundSampleId;
  label: string;
  text: string;
  tags: readonly string[];
  ageDays: number;
}

/** 三条固定示例（读书 / 产品 / 生活），与现有本机示例同源；带标签便于看到批注提示里的共享线索 */
export const PLAYGROUND_SAMPLES: readonly PlaygroundSample[] = [
  {
    id: 'reading',
    label: '读书',
    text: '读《卡片笔记写作法》：记下来只是开始，愿意回头看才算数。',
    tags: ['读书', '卡片笔记'],
    ageDays: 3,
  },
  {
    id: 'product',
    label: '产品',
    text: '本地优先意味着点发送就先落库，不等网络。',
    tags: ['产品', '本地优先'],
    ageDays: 5,
  },
  {
    id: 'life',
    label: '生活',
    text: '东湖绿道骑了一圈，傍晚的风比早上更舒服。',
    tags: ['生活', '东湖'],
    ageDays: 7,
  },
] as const;

/** 对读 / 周记需要第二条笔记：自己写只有一条时，用这句固定样片补位（提示词预览里会如实出现） */
const SAMPLE_PAIR_FALLBACK: PlaygroundNote = {
  id: 'playground-pair-note',
  content: '重读旧笔记时，才发现很多想法早就写过。',
  createdAt: 0,
  tags: ['读书'],
};

function sampleNoteId(sampleId: PlaygroundSampleId): string {
  return `playground-sample-${sampleId}`;
}

export function sampleMaterial(sampleId: PlaygroundSampleId, now: number): PlaygroundMaterial {
  const pool: PlaygroundNote[] = PLAYGROUND_SAMPLES.map((sample) => ({
    id: sampleNoteId(sample.id),
    content: sample.text,
    createdAt: now - sample.ageDays * DAY_MS,
    tags: sample.tags,
  }));
  const primary = pool.find((note) => note.id === sampleNoteId(sampleId)) ?? pool[0]!;
  return { source: 'sample', primary, pool, now };
}

export function customMaterial(text: string, now: number): PlaygroundMaterial {
  const primary: PlaygroundNote = { id: PLAYGROUND_CUSTOM_ID, content: text, createdAt: now };
  return { source: 'custom', primary, pool: [primary], now };
}

export function mineMaterial(primary: PlaygroundNote, recent: readonly PlaygroundNote[], now: number): PlaygroundMaterial {
  const pool = recent.some((note) => note.id === primary.id) ? [...recent] : [primary, ...recent];
  return { source: 'mine', primary, pool, now };
}

export function ageDaysOf(note: Pick<PlaygroundNote, 'createdAt'>, now: number): number {
  return Math.max(0, Math.floor((now - note.createdAt) / DAY_MS));
}

function tagsOf(note: PlaygroundNote): string[] {
  if (note.tags && note.tags.length > 0) return [...note.tags];
  return parseTags(note.content).map((tag) => tag.name);
}

function commonTags(a: readonly string[], b: readonly string[]): string[] {
  const keys = new Set(b.map((tag) => tag.toLowerCase()));
  return a.filter((tag) => keys.has(tag.toLowerCase()));
}

function singleInput(material: PlaygroundMaterial): AnnotationInput {
  const note = material.primary;
  const tags = tagsOf(note).slice(0, 3);
  return {
    noteId: note.id,
    content: note.content,
    ageDays: ageDaysOf(note, material.now),
    ...(tags.length > 0 ? { sharedTags: tags } : {}),
  };
}

interface PairPick {
  note: PlaygroundNote;
  relation: number | null;
}

/** 对读伙伴：同批笔记里相关度最高的一条；自己写只有一条时用固定样片补位（不带相关度） */
function pairPick(material: PlaygroundMaterial): PairPick {
  const primary = material.primary;
  const others = material.pool.filter((note) => note.id !== primary.id);
  if (others.length > 0) {
    const [match] = findRelatedMatches(primary, others, { limit: 1 });
    const note = match ? others.find((item) => item.id === match.id) : undefined;
    if (match && note) return { note, relation: match.percent };
    return { note: others[0]!, relation: null };
  }
  return {
    note: { ...SAMPLE_PAIR_FALLBACK, createdAt: material.now - 5 * DAY_MS },
    relation: null,
  };
}

function pairInput(material: PlaygroundMaterial): AnnotationInput {
  const primary = material.primary;
  const pick = pairPick(material);
  const tags = commonTags(tagsOf(primary), tagsOf(pick.note)).slice(0, 3);
  return {
    noteId: primary.id,
    content: primary.content,
    ageDays: ageDaysOf(primary, material.now),
    pairNoteId: pick.note.id,
    pairContent: pick.note.content,
    ...(pick.relation !== null ? { pairRelation: pick.relation } : {}),
    ...(tags.length > 0 ? { sharedTags: tags } : {}),
  };
}

function byCreatedAsc(a: PlaygroundNote, b: PlaygroundNote): number {
  return a.createdAt - b.createdAt || a.id.localeCompare(b.id);
}

/** 周记批注的卡片池：示例全部三张；我的笔记取最近 7 天（不足两条取最近 8 条并保证含当前选中）；自己写只有一条 */
function weeklyNotes(material: PlaygroundMaterial): PlaygroundNote[] {
  if (material.source === 'sample') return [...material.pool].sort(byCreatedAsc);
  if (material.source === 'mine') {
    const inWeek = material.pool.filter(
      (note) => note.createdAt >= material.now - WEEK_MS && note.createdAt <= material.now + DAY_MS,
    );
    if (inWeek.length >= 2) return [...inWeek].sort(byCreatedAsc);
    const recent = [...material.pool].sort((a, b) => b.createdAt - a.createdAt).slice(0, WEEKLY_ANNOTATION_MAX_CARDS);
    if (!recent.some((note) => note.id === material.primary.id)) {
      if (recent.length >= WEEKLY_ANNOTATION_MAX_CARDS) recent[recent.length - 1] = material.primary;
      else recent.push(material.primary);
    }
    return recent.sort(byCreatedAsc);
  }
  return [material.primary];
}

function toWeeklyCards(notes: readonly PlaygroundNote[]): WeeklyAnnotationCard[] {
  return notes.map((note) => ({ id: note.id, content: note.content, createdAt: note.createdAt }));
}

function pad2(value: number): string {
  return value < 10 ? `0${value}` : `${value}`;
}

function dayKey(timestamp: number): string {
  const d = new Date(timestamp);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function monthDay(timestamp: number): string {
  const d = new Date(timestamp);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function weeklyInput(material: PlaygroundMaterial): WeeklyAnnotationInput {
  const notes = weeklyNotes(material);
  const timestamps = notes.map((note) => note.createdAt);
  const start = Math.min(...timestamps);
  const end = Math.max(...timestamps);
  const rangeLabel = dayKey(start) === dayKey(end) ? monthDay(start) : `${monthDay(start)}–${monthDay(end)}`;
  const tagCounts = new Map<string, number>();
  for (const note of notes) {
    for (const tag of tagsOf(note)) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
  }
  const tags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
    .slice(0, 5)
    .map(([name]) => name);
  return {
    weekKey: dayKey(start),
    rangeLabel,
    weekNoteCount: notes.length,
    activeDays: new Set(timestamps.map(dayKey)).size,
    tags,
    cards: toWeeklyCards(notes),
  };
}

/** 本周一页：素材与周记批注同一套周卡池与上限（按时间取 8 条、每条 160 字、常写标签）；不传上一条 */
function weeklyPageInput(material: PlaygroundMaterial): WeeklyPageInput {
  return weeklyInput(material);
}

function mapInput(material: PlaygroundMaterial): MapInsightInput {
  const notes = material.source === 'custom' ? [material.primary] : material.pool;
  const map = buildCognitiveMap(
    notes.map((note) => ({ id: note.id, content: note.content, createdAt: note.createdAt, deletedAt: null })),
    material.now,
  );
  const textById = new Map(notes.map((note) => [note.id, note.content]));
  const snippets = new Map<string, string>();
  for (const region of map.regions) {
    const sampleId = region.sampleIds[0];
    const content = sampleId ? textById.get(sampleId) : undefined;
    if (sampleId && content) snippets.set(sampleId, content);
  }
  return { map, snippets };
}

/** 文档选区：用素材正文当选中的片段，标题取首行（与真实入口同一输入契约） */
function docInput(material: PlaygroundMaterial): DocSelectionInput {
  const text = material.primary.content.trim();
  const firstLine = text.split(/\r?\n/, 1)[0] ?? text;
  return {
    docId: material.primary.id,
    title: firstLine.trim().slice(0, 24) || '未命名文档',
    selection: text,
    action: 'explain',
  };
}

/** 文档要点：整篇正文（内核再按 ≤4000 截断）；标题取首行 */
function docDigestInput(material: PlaygroundMaterial): DocDigestInput {
  const text = material.primary.content.trim();
  return { docId: material.primary.id, title: (text.split(/\r?\n/, 1)[0] ?? text).trim().slice(0, 24) || '未命名文档', content: text };
}

/** 文档问答：用示例正文切块后取 top 3，配一个固定的通读问题（可改素材重试） */
function docQaInput(material: PlaygroundMaterial): DocQaInput {
  const text = material.primary.content.trim();
  const question = '这篇文档主要在说什么？';
  const picked = pickTopChunks(splitDocChunks(text), question);
  return { title: (text.split(/\r?\n/, 1)[0] ?? text).trim().slice(0, 24) || '未命名文档', question, chunks: toQaChunks(picked) };
}

/** 选区润色：用示例正文当被润色的选区（内核再按 ≤1200 截断），动作默认润色 */
function docPolishInput(material: PlaygroundMaterial): DocPolishInput {
  const text = material.primary.content.trim();
  return { docId: material.primary.id, title: (text.split(/\r?\n/, 1)[0] ?? text).trim().slice(0, 24) || '未命名文档', selection: text, action: 'polish' };
}

/** 相关挑选：当前素材为主笔记，同批其它笔记（或固定样片）作候选摘要（内核再截断到 top 8 / 每条 ≤120） */
function relatedPickInput(material: PlaygroundMaterial): RelatedPickInput {
  const primary = material.primary;
  const others = material.source === 'custom' ? [] : material.pool.filter((note) => note.id !== primary.id);
  const pool = others.length > 0 ? others : [{ ...SAMPLE_PAIR_FALLBACK, createdAt: material.now - 5 * DAY_MS }];
  return { noteId: primary.id, content: primary.content, candidates: buildRelatedCandidates(pool) };
}

/** 标签建议：当前素材正文 + 同批其它笔记与示例里出现过的标签名（当前笔记自己的标签代表已写上，不再当候选） */
function tagSuggestInput(material: PlaygroundMaterial): TagSuggestInput {
  const notes = material.source === 'custom' ? [] : material.pool.filter((note) => note.id !== material.primary.id);
  const tags = new Set<string>();
  for (const note of notes) for (const tag of tagsOf(note)) tags.add(tag);
  for (const sample of PLAYGROUND_SAMPLES) for (const tag of sample.tags) tags.add(tag);
  const own = new Set(tagsOf(material.primary));
  for (const tag of own) tags.delete(tag);
  return { noteId: material.primary.id, content: material.primary.content, tags: [...tags].slice(0, 60) };
}

type PlaygroundInputBuilders = {
  [K in LlmTaskId]: (material: PlaygroundMaterial) => LlmTaskInput<K>;
};

const INPUT_BUILDERS: PlaygroundInputBuilders = {
  'annotation.single': singleInput,
  'annotation.pair': pairInput,
  'annotation.weekly': weeklyInput,
  'map.insight': mapInput,
  'doc.selection': docInput,
  'doc.digest': docDigestInput,
  'doc.qa': docQaInput,
  'doc.polish': docPolishInput,
  'related.pick': relatedPickInput,
  'tag.suggest': tagSuggestInput,
  'weekly.page': weeklyPageInput,
};

/** 把当前素材组装成指定任务的输入（与真实入口同一套输入契约） */
export function playgroundTaskInput<K extends LlmTaskId>(taskId: K, material: PlaygroundMaterial): LlmTaskInput<K> {
  return INPUT_BUILDERS[taskId](material);
}

/** 校样台左页「会发出去」：直接取注册表的提示词构造（与真实运行同源，不会漂移） */
export function playgroundPrompt<K extends LlmTaskId>(taskId: K, material: PlaygroundMaterial): LlmPrompt {
  return llmTaskSpec(taskId).buildPrompt(playgroundTaskInput(taskId, material));
}

export type PlaygroundContext =
  | { kind: 'pair'; pairText: string }
  | { kind: 'week'; cards: number; snippets: number }
  | { kind: 'map'; notes: number; regions: number };

/** 素材卡下的一行上下文摘要（对读伙伴 / 本周几条 / 地图几片高地） */
export function playgroundContext(taskId: LlmTaskId, material: PlaygroundMaterial): PlaygroundContext | null {
  switch (taskId) {
    case 'annotation.single':
      return null;
    case 'annotation.pair':
      return { kind: 'pair', pairText: pairPick(material).note.content };
    case 'annotation.weekly':
    case 'weekly.page': {
      const cards = weeklyNotes(material);
      const snippets = selectWeeklyCardSnippets(toWeeklyCards(cards)).length;
      return { kind: 'week', cards: cards.length, snippets };
    }
    case 'map.insight': {
      const { map } = mapInput(material);
      return { kind: 'map', notes: map.total, regions: map.regions.length };
    }
    case 'doc.selection':
    case 'doc.digest':
    case 'doc.qa':
    case 'doc.polish':
    case 'related.pick':
    case 'tag.suggest':
      return null;
  }
}