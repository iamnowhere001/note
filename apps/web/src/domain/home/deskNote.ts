/**
 * 首页「桌边旧笺」选卡（M173-05 / 产品体验方案 2026-12 提案 B）：纯函数、本机确定性、无 DOM 依赖。
 * 来路顺序：那年今日（往年同月同日）→ 30 天前的今天 → 至少 7 天前写的旧卡（按「日期|笔记 id」哈希排定当天顺序）。
 */
import { splitCardTags } from '../notes/viewText.ts';
import { richToPlain } from '../rich/richText.ts';

/** 旧卡的年龄下限（整天）：与每日回顾默认的「只挑写于 7 天前」一致 */
export const DESK_MIN_AGE_DAYS = 7;
/** 「30 天前的今天」往回数的日历天数 */
export const DESK_MONTH_AGO_DAYS = 30;
/** 摘要最多保留的字符数（换行压成空格；超出加省略号，CSS 再按两行截断） */
export const DESK_EXCERPT_LIMIT = 120;

const DAY_MS = 24 * 60 * 60 * 1000;

export type DeskSource = 'onthisday' | 'monthAgo' | 'old';

export interface DeskNoteRef {
  id: string;
  createdAt: number;
  deletedAt?: number | null;
}

export interface DeskPick {
  id: string;
  source: DeskSource;
}

function startOfDay(ts: number): number {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** FNV-1a 32 位：本机确定性哈希，只用来给同一天的旧卡排一个固定的抽取顺序 */
export function deskHash(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * 当天旧笺候选池（按优先顺序）：那年今日 → 30 天前的今天 → 其余旧卡（哈希升序）。
 * `date` 是今天本地日期 YYYY-MM-DD；日期解析失败时退回空池。
 */
export function deskNotePool(notes: readonly DeskNoteRef[], date: string): DeskPick[] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return [];
  const y = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const todayStart = new Date(y, month, day).getTime();
  const monthAgo = new Date(y, month, day - DESK_MONTH_AGO_DAYS);
  const onThisDay: DeskNoteRef[] = [];
  const monthAgoDay: DeskNoteRef[] = [];
  const old: DeskNoteRef[] = [];
  for (const note of notes) {
    if (note.deletedAt) continue;
    const c = new Date(note.createdAt);
    if (c.getFullYear() < y && c.getMonth() === month && c.getDate() === day) {
      onThisDay.push(note);
      continue;
    }
    if (
      c.getFullYear() === monthAgo.getFullYear() &&
      c.getMonth() === monthAgo.getMonth() &&
      c.getDate() === monthAgo.getDate()
    ) {
      monthAgoDay.push(note);
      continue;
    }
    const ageDays = Math.floor((todayStart - startOfDay(note.createdAt)) / DAY_MS);
    if (ageDays >= DESK_MIN_AGE_DAYS) old.push(note);
  }
  const byNewest = (a: DeskNoteRef, b: DeskNoteRef) => b.createdAt - a.createdAt || a.id.localeCompare(b.id);
  const byHash = (a: DeskNoteRef, b: DeskNoteRef) =>
    deskHash(`${date}|${a.id}`) - deskHash(`${date}|${b.id}`) || a.id.localeCompare(b.id);
  const pool: DeskPick[] = [];
  for (const n of [...onThisDay].sort(byNewest)) pool.push({ id: n.id, source: 'onthisday' });
  for (const n of [...monthAgoDay].sort(byNewest)) pool.push({ id: n.id, source: 'monthAgo' });
  for (const n of [...old].sort(byHash)) pool.push({ id: n.id, source: 'old' });
  return pool;
}

/** 按当天盐值取池里的一张（「换一张」= 盐值 +1 循环；池空返回 null） */
export function pickDeskNote(pool: readonly DeskPick[], salt: number): DeskPick | null {
  if (pool.length === 0) return null;
  const n = Math.trunc(salt);
  const index = ((n % pool.length) + pool.length) % pool.length;
  return pool[index] ?? null;
}

/** 旧笺摘要：去掉 #标签 与轻标记、换行压成空格、超长按字素截断加省略号 */
export function deskNoteExcerpt(content: string, limit = DESK_EXCERPT_LIMIT): string {
  const plain = richToPlain(splitCardTags(content).body, { listMarkers: false }).replace(/\s+/g, ' ').trim();
  const chars = Array.from(plain);
  if (chars.length <= limit) return plain;
  return `${chars.slice(0, limit).join('').trimEnd()}…`;
}
