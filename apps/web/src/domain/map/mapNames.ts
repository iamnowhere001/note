/**
 * 认知地图高地命名（M59-01）：正文首句 / 线索词可能夹着链接、原始 ID 或长随机串，
 * 不能直接当高地名；这里统一清洗、限长，并保证同一张图上的非标签高地互不重名。
 */

export const MAP_REGION_NAME_MAX = 12;

const URL_RE = /(?:https?:\/\/|www\.)\S+/gi;
const CLAUSE_SPLIT_RE = /[，。；：！？,.;:!?\s]+/;
const MARKER_RE = /^(?:[-*+•·>]+|\d+[.、)])\s*/;
const EDGE_PUNCT_RE = /^[，。；：、,.;:!?！？"'“”‘’()（）[\]【】]+|[，。；：、,.;:!?！？"'“”‘’()（）[\]【】]+$/g;
const ASCII_TOKEN_RE = /^[a-z0-9][a-z0-9_-]*$/i;
const HEX_RE = /^[0-9a-f]{10,}$/i;
const HAS_LETTER_RE = /[A-Za-z\u3400-\u9fff]/;
const DIGIT_RE = /\d/;

/** 看起来不像自然语言的片段：纯数字/符号、链接、长随机 token（含 ID / hash） */
export function isOpaqueText(text: string): boolean {
  const t = text.trim();
  if (t.length === 0) return true;
  if (/^(?:https?:\/\/|www\.)/i.test(t)) return true;
  if (!HAS_LETTER_RE.test(t)) return true;
  if (HEX_RE.test(t)) return true;
  if (ASCII_TOKEN_RE.test(t) && t.length >= 12 && (DIGIT_RE.test(t) || t.length >= 16)) return true;
  return false;
}

/** 摘出可读首句：去链接、标记与首尾标点；空串表示没有可用的自然语言片段 */
export function cleanClause(raw: string): string {
  let t = raw.replace(URL_RE, ' ').replace(/[`*_~]/g, '').trim();
  t = t.replace(MARKER_RE, '').trim();
  t = t.replace(EDGE_PUNCT_RE, '').replace(/\s+/g, ' ').trim();
  if (isOpaqueText(t)) return '';
  return t;
}

function clampName(text: string, max = MAP_REGION_NAME_MAX): string {
  const trimmed = text.trim();
  const chars = [...trimmed];
  return chars.length <= max ? trimmed : chars.slice(0, max).join('');
}

function firstMeaningfulClause(plain: string): string {
  const cleaned = plain.replace(URL_RE, ' ');
  for (const part of cleaned.split(CLAUSE_SPLIT_RE)) {
    const clause = cleanClause(part);
    if (clause.length > 0) return clause;
  }
  return '';
}

function usableClue(clue: string): boolean {
  if (isOpaqueText(clue)) return false;
  return [...clue].length <= 6;
}

/** 单张孤立卡片：优先正文首句；首句不可用时退到线索词；仍为空返回空串交给调用方兜底 */
export function singleNoteRegionName(plain: string, clues: readonly string[]): string {
  const clause = firstMeaningfulClause(plain);
  if (clause.length > 0) return clampName([...clause].slice(0, 8).join(''));
  const clue = clues.find(usableClue);
  return clue ? clampName(clue) : '';
}

/** 内容簇：多张优先「线索词 · 线索词」，没有可用线索时退回首句 / 线索词 */
export function clusterRegionName(plain: string, clues: readonly string[], size: number): string {
  if (size === 1) return singleNoteRegionName(plain, clues) || '随记';
  const usable = clues.filter(usableClue);
  if (usable.length >= 2) return clampName(`${usable[0]} · ${usable[1]}`);
  if (usable.length === 1) return clampName(usable[0]!);
  return singleNoteRegionName(plain, clues) || '随记';
}

/** 同图唯一命名：重复时截短并追加递增序号（仍不超过上限） */
export function uniqueRegionName(raw: string, used: Set<string>): string {
  const base = clampName(raw) || '随记';
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  for (let n = 2; n < 1000; n += 1) {
    const suffix = ` ${n}`;
    const stem = [...base].slice(0, Math.max(1, MAP_REGION_NAME_MAX - suffix.length)).join('');
    const candidate = `${stem}${suffix}`;
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
  used.add(base);
  return base;
}
