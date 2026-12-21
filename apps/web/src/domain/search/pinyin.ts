/** 拼音/首字母搜索（纯本地派生索引）：拼音表从 public/pinyin.json 按需加载，不进入首屏包。 */
import { normalizeText, parseSearchQuery, parseTags, tagNameKey } from '@note/core';
import type { SearchHit, NoteView } from '../notes/view.ts';

/** 每个字对应一组读音（含常见多音字补充） */
export type PinyinTable = ReadonlyMap<string, readonly string[]>;

/** 常见多音字补充读音：Foundation 单字转写只给一个读音，这里补上日常高频读法 */
const HETERONYMS: Record<string, string> = {
  觉: 'jue jiao',
  长: 'chang zhang',
  行: 'xing hang',
  重: 'zhong chong',
  还: 'hai huan',
  乐: 'le yue',
  了: 'le liao',
  的: 'de di',
  地: 'di de',
  得: 'de dei',
  着: 'zhe zhao zhuo',
  和: 'he huo',
  会: 'hui kuai',
  数: 'shu shuo',
  调: 'diao tiao',
  弹: 'dan tan',
  参: 'can shen',
  差: 'cha chai',
  传: 'chuan zhuan',
  单: 'dan shan',
  给: 'gei ji',
  划: 'hua',
  奇: 'qi ji',
  解: 'jie xie',
  落: 'luo la',
  模: 'mo mu',
  朴: 'pu piao',
  强: 'qiang jiang',
  圈: 'quan juan',
  色: 'se shai',
  省: 'sheng xing',
  盛: 'sheng cheng',
  识: 'shi zhi',
  说: 'shuo shui',
  似: 'si shi',
  宿: 'su xiu',
  提: 'ti di',
  系: 'xi ji',
  吓: 'xia he',
  血: 'xue xie',
  择: 'ze zhai',
  扎: 'zha za',
  折: 'zhe she',
  背: 'bei bei',
  曾: 'ceng zeng',
  乘: 'cheng sheng',
  大: 'da dai',
  当: 'dang dang',
  倒: 'dao dao',
  度: 'du duo',
  恶: 'e wu',
  更: 'geng geng',
  供: 'gong gong',
  观: 'guan guan',
  冠: 'guan guan',
  闷: 'men men',
  难: 'nan nan',
  宁: 'ning ning',
  应: 'ying ying',
  载: 'zai zai',
  占: 'zhan zhan',
  种: 'zhong zhong',
  转: 'zhuan zhuan',
};

function parseReadings(raw: string): string[] {
  const out: string[] = [];
  for (const part of raw.split(/\s+/u)) {
    const reading = part.trim();
    if (reading && /^[a-z]+$/u.test(reading) && !out.includes(reading)) out.push(reading);
  }
  return out;
}

let tablePromise: Promise<PinyinTable | null> | null = null;

export function buildPinyinTable(data: Record<string, string>): PinyinTable {
  const grouped = new Map<string, string[]>();
  for (const [syllable, chars] of Object.entries(data)) {
    for (const ch of chars) {
      const list = grouped.get(ch);
      if (list) {
        if (!list.includes(syllable)) list.push(syllable);
      } else {
        grouped.set(ch, [syllable]);
      }
    }
  }
  for (const [ch, raw] of Object.entries(HETERONYMS)) {
    const extra = parseReadings(raw);
    if (extra.length === 0) continue;
    const cur = grouped.get(ch) ?? [];
    for (const r of extra) if (!cur.includes(r)) cur.push(r);
    grouped.set(ch, cur);
  }
  return grouped;
}

export async function loadPinyinTable(): Promise<PinyinTable | null> {
  if (!tablePromise) {
    tablePromise = fetch('/pinyin.json')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('pinyin table unavailable'))))
      .then((data: Record<string, string>) => {
        if (!data || typeof data !== 'object') throw new Error('bad pinyin table');
        return buildPinyinTable(data);
      })
      .catch(() => {
        tablePromise = null;
        return null;
      });
  }
  return tablePromise;
}

const PINYIN_TERM_RE = /^[a-z]{2,}$/;

export function isPinyinTerm(term: string): boolean {
  return PINYIN_TERM_RE.test(normalizeText(term));
}

/** 查询里是否含有可走拼音匹配的纯字母词（长度 ≥ 2） */
export function hasPinyinQuery(query: string): boolean {
  return parseSearchQuery(query).terms.some(isPinyinTerm);
}

export interface PinyinUnit {
  readings: readonly string[];
  initials: readonly string[];
}

export interface PinyinEntry<T extends NoteView = NoteView> {
  note: T;
  /** 按字/英文词切分的音节单元（标点处用空单元隔断） */
  units: PinyinUnit[];
  /** 主读音拼接串（快路径） */
  full: string;
  /** 主读音首字母串（快路径） */
  initials: string;
}

export function derivePinyinEntry<T extends NoteView>(note: T, table: PinyinTable): PinyinEntry<T> {
  let full = '';
  let initials = '';
  let ascii = '';
  const units: PinyinUnit[] = [];
  const flushAscii = () => {
    if (!ascii) return;
    const word = ascii.toLowerCase();
    units.push({ readings: [word], initials: [word[0]!] });
    full += word;
    initials += word[0]!;
    ascii = '';
  };
  for (const ch of note.content) {
    const readings = table.get(ch);
    if (readings && readings.length > 0) {
      flushAscii();
      units.push({ readings, initials: readings.map((r) => r[0]!) });
      full += readings[0]!;
      initials += readings[0]![0]!;
      continue;
    }
    // 快速路径：ASCII 字母/数字直接累积（避免每个字符都走正则）
    const code = ch.charCodeAt(0);
    if (ch.length === 1 && ((code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122))) {
      ascii += ch;
      continue;
    }
    flushAscii();
    units.push({ readings: [], initials: [] });
  }
  flushAscii();
  return { note, units, full, initials };
}

function matchFullFrom(units: PinyinUnit[], index: number, rest: string): boolean {
  if (index >= units.length) return false;
  const unit = units[index]!;
  if (unit.readings.length === 0) return false;
  for (const reading of unit.readings) {
    if (reading.startsWith(rest)) return true;
    if (rest.startsWith(reading)) {
      const next = rest.slice(reading.length);
      if (next.length === 0 || matchFullFrom(units, index + 1, next)) return true;
    }
  }
  return false;
}

function matchInitialsFrom(units: PinyinUnit[], index: number, pos: number, term: string): boolean {
  if (pos >= term.length) return true;
  if (index >= units.length) return false;
  const unit = units[index]!;
  if (unit.initials.length === 0 || !unit.initials.includes(term[pos]!)) return false;
  return matchInitialsFrom(units, index + 1, pos + 1, term);
}

export function pinyinMatchesEntry(entry: Pick<PinyinEntry, 'full' | 'initials' | 'units'>, term: string): boolean {
  const t = normalizeText(term);
  if (!PINYIN_TERM_RE.test(t)) return false;
  if (entry.full.includes(t) || entry.initials.includes(t)) return true;
  const first = t[0]!;
  for (let i = 0; i < entry.units.length; i += 1) {
    const unit = entry.units[i]!;
    if (unit.readings.some((r) => r[0] === first) && matchFullFrom(entry.units, i, t)) return true;
    if (unit.initials.includes(first) && matchInitialsFrom(entry.units, i, 0, t)) return true;
  }
  return false;
}

const indexCache = new WeakMap<object, { table: PinyinTable; entries: PinyinEntry[] }>();
/** 单卡派生缓存：卡片对象未换且正文未变时复用（只读快照未修改的卡片会复用同一对象） */
const noteEntryCache = new WeakMap<object, { table: PinyinTable; content: string; entry: PinyinEntry }>();

function entryOf(note: NoteView, table: PinyinTable): PinyinEntry {
  const hit = noteEntryCache.get(note);
  if (hit && hit.table === table && hit.content === note.content) return hit.entry;
  const entry = derivePinyinEntry(note, table);
  noteEntryCache.set(note, { table, content: note.content, entry });
  return entry;
}

function entriesFor(notes: NoteView[], table: PinyinTable): PinyinEntry[] {
  const hit = indexCache.get(notes);
  if (hit && hit.table === table) return hit.entries;
  const entries: PinyinEntry[] = [];
  for (const note of notes) {
    if (note.deletedAt === null) entries.push(entryOf(note, table));
  }
  indexCache.set(notes, { table, entries });
  return entries;
}

function matchesTag(note: NoteView, tagQuery: string): boolean {
  const raw = tagNameKey(tagQuery.replace(/^#/, ''));
  const prefix = raw.endsWith('/*');
  const key = prefix ? raw.slice(0, -2) : raw;
  return parseTags(note.content).some((t) =>
    prefix ? t.key === key || t.key.startsWith(`${key}/`) : t.key === key,
  );
}

function dayStart(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

const ESCAPE_RE = /[.*+?^${}()|[\]\\]/g;

function compileTermRegexes(terms: string[]): RegExp[] {
  return terms.map((t) => new RegExp(t.replace(ESCAPE_RE, '\\$&'), 'giu'));
}

function directScore(normalized: string, content: string, normalizedTerms: string[], regexes: RegExp[]): number {
  let score = 0;
  for (let i = 0; i < normalizedTerms.length; i += 1) {
    const t = normalizedTerms[i]!;
    if (!normalized.includes(t)) continue;
    score += content.match(regexes[i]!)?.length ?? 0;
  }
  return score;
}

/** 在直接搜索命中之外，用拼音派生索引补齐中文卡片命中；过滤条件与直接搜索保持一致 */
export function searchWithPinyin<T extends NoteView>(
  notes: T[],
  direct: Array<SearchHit<T>>,
  query: string,
  table: PinyinTable,
): Array<SearchHit<T>> {
  const f = parseSearchQuery(query);
  if (!f.terms.some(isPinyinTerm)) return direct;
  const normalizedTerms = f.terms.map(normalizeText);
  const regexes = compileTermRegexes(f.terms);
  const beforeLimit = f.before !== null ? (() => {
    const next = new Date(f.before);
    next.setDate(next.getDate() + 1);
    return next.getTime();
  })() : null;
  const seen = new Set(direct.map((h) => h.note.id));
  const merged = [...direct];
  for (const entry of entriesFor(notes, table)) {
    const note = entry.note;
    if (seen.has(note.id)) continue;
    if (f.tag && !matchesTag(note, f.tag)) continue;
    if (f.hasImage && note.attachmentIds.length === 0) continue;
    if (f.pinnedOnly && !note.pinned) continue;
    if (f.after !== null && dayStart(note.createdAt) < f.after) continue;
    if (beforeLimit !== null && dayStart(note.createdAt) >= beforeLimit) continue;
    const normalized = normalizeText(note.content);
    let ok = true;
    let pinyinHit = 0;
    for (let i = 0; i < normalizedTerms.length; i += 1) {
      if (normalized.includes(normalizedTerms[i]!)) continue;
      if (pinyinMatchesEntry(entry, f.terms[i]!)) {
        pinyinHit += 1;
        continue;
      }
      ok = false;
      break;
    }
    if (!ok) continue;
    seen.add(note.id);
    merged.push({ note: note as T, score: Math.max(1, directScore(normalized, note.content, normalizedTerms, regexes) + pinyinHit) });
  }
  return merged.sort(
    (a, b) => b.score - a.score || b.note.createdAt - a.note.createdAt || (a.note.id < b.note.id ? -1 : 1),
  );
}
