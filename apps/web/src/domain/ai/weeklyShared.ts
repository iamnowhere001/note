/** 周记批注与本周一页共享的纯函数内核：时间排序、缓存哈希、标签去重、关键词清洗、沉默词识别与按时间淘汰缓存。 */
import { hashText } from '../common/text.ts';
import {
  cleanAnnotationLine,
  eachStorageKeys,
  removeStorageKey,
  type AnnotationStorage,
} from './annotationStore.ts';
import { isSilenceReply, stripReasoningText } from './llm.ts';

export interface WeeklyCardLike {
  id: string;
  content: string;
  createdAt: number;
}

/** 按创建时间升序，同一时间按 id 字典序（保证缓存键与片段顺序确定） */
export function byTimeThenId(a: WeeklyCardLike, b: WeeklyCardLike): number {
  return a.createdAt - b.createdAt || a.id.localeCompare(b.id);
}

export function sortedCards<T extends WeeklyCardLike>(cards: readonly T[]): T[] {
  return [...cards].sort(byTimeThenId);
}

/** 该周全量笔记（id 与正文）的内容哈希：编辑 / 删卡 / 换周自然失效 */
export function weeklyCardsHash(cards: readonly WeeklyCardLike[]): string {
  const body = sortedCards(cards)
    .map((c) => `${c.id}:${c.content}`)
    .join('\n');
  return hashText(body).toString(36);
}

/** 标签名去首尾空白、去重，最多取 max 个 */
export function dedupeWeeklyTags(tags: readonly string[], max: number): string[] {
  const out: string[] = [];
  for (const tag of tags) {
    const name = tag.trim();
    if (name.length > 0 && !out.includes(name)) out.push(name);
    if (out.length >= max) break;
  }
  return out;
}

/** 关键词清洗：去首尾书名号 / 引号 / 井号与内部标点，空串或超长返回 null */
export function cleanWeeklyKeyword(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const kw = value
    .replace(/^[#《「『（(]+/, '')
    .replace(/[》」』）)]+$/, '')
    .replace(/[，,。.；;？?！!、\s]+/g, '')
    .trim();
  if (kw.length === 0 || kw.length > max) return null;
  return kw;
}

/** 整条回复是否是沉默词（取去掉思考块后的首个非空行判断） */
export function looksLikeWeeklySilence(raw: string): boolean {
  const line = stripReasoningText(raw)
    .split(/\r?\n/)
    .map((item) => cleanAnnotationLine(item, true))
    .find((item) => item.length > 0);
  return line ? isSilenceReply(line) : false;
}

/** 读取缓存条目的写入时间，坏 JSON / 无时间返回 0（淘汰时最旧优先） */
export function weeklyEntryAt(storage: AnnotationStorage, key: string): number {
  try {
    const raw = storage.getItem(key);
    if (!raw) return 0;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return 0;
    const at = (parsed as Record<string, unknown>).at;
    return typeof at === 'number' && Number.isFinite(at) ? at : 0;
  } catch {
    return 0;
  }
}

export interface WeeklyCacheWrite {
  /** 缓存键（同一周同一快照只留一条） */
  key: string;
  /** 整个命名空间的键前缀（如 `note.annot.week.v2.`） */
  prefix: string;
  /** 当前周的快照前缀：写入时立即作废同周旧快照 */
  ownPrefix: string;
  /** 命名空间允许保留的总条数（含本次写入） */
  max: number;
  /** 已校验并组装好的条目 */
  value: unknown;
}

/** 写入周缓存：同周旧快照删除；命名空间超过 max 时按 at 淘汰最旧；存储不可用或写入失败不抛出 */
export function writeWeeklyCache(storage: AnnotationStorage | null, opts: WeeklyCacheWrite): void {
  if (!storage || typeof storage.setItem !== 'function') return;
  const { key, prefix, ownPrefix, max, value } = opts;
  const existing = eachStorageKeys(storage, prefix);
  for (const other of existing) {
    if (other !== key && other.startsWith(ownPrefix)) removeStorageKey(storage, other);
  }
  const others = existing.filter((k) => k !== key && !k.startsWith(ownPrefix));
  if (others.length >= max) {
    const sorted = others.map((k) => ({ key: k, at: weeklyEntryAt(storage, k) })).sort((a, b) => a.at - b.at);
    const overflow = sorted.length - (max - 1);
    for (let i = 0; i < overflow; i += 1) removeStorageKey(storage, sorted[i]!.key);
  }
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // 写入失败不影响本次展示
  }
}
