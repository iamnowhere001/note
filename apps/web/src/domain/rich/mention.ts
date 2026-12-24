/** @memo 提及的纯逻辑：识别光标前的 `@查询词`、候选过滤与摘要标签。 */
import { parseTags } from '@note/core';
import { richToPlain } from './richText.ts';

export interface MentionTarget {
  id: string;
  content: string;
}

export interface MentionOption {
  id: string;
  label: string;
  snippet: string;
}

export interface MentionToken {
  /** `@` 的下标 */
  start: number;
  /** 当前片段结束位置（不含空格） */
  end: number;
  /** `@` 之后到光标之间的查询词 */
  prefix: string;
}

const MENTION_BOUNDARY = /[\s([{（【，,。：:；;、!！?？]/u;
const MAX_PREFIX = 24;
const LABEL_CHARS = 16;

/** 取笔记正文（去标签、去标记、压空白）作为提及胶囊的显示名；空笔记返回空串由界面兜底 */
export function mentionLabel(content: string): string {
  const plain = richToPlain(content, { listMarkers: false });
  const refs = parseTags(plain);
  let body = '';
  let pos = 0;
  for (const ref of refs) {
    body += plain.slice(pos, ref.start);
    pos = ref.end;
  }
  body += plain.slice(pos);
  const clean = body.replace(/\s+/gu, ' ').replace(/[\\[\]@]/g, '').trim();
  if (clean.length === 0) return '';
  const chars = [...clean];
  return chars.length > LABEL_CHARS ? `${chars.slice(0, LABEL_CHARS).join('')}…` : clean;
}

/** 光标前是否处于一个 `@查询词` 片段中（`@` 需在行首/空白/开括号/标点之后，避免邮箱误触发） */
export function detectMentionToken(text: string, caret: number): MentionToken | null {
  if (caret < 0 || caret > text.length) return null;
  let i = caret - 1;
  while (i >= 0 && caret - i <= MAX_PREFIX + 1) {
    const ch = text[i] as string;
    if (ch === '@') {
      const prev = i === 0 ? '' : (text[i - 1] as string);
      if (prev !== '' && !MENTION_BOUNDARY.test(prev)) return null;
      const prefix = text.slice(i + 1, caret);
      if (/\s/.test(prefix)) return null;
      let end = caret;
      while (end < text.length && !/\s/.test(text[end] as string) && end - caret < MAX_PREFIX) end += 1;
      return { start: i, end, prefix };
    }
    if (/\s/.test(ch)) return null;
    i -= 1;
  }
  return null;
}

/** 按查询词过滤候选（保持传入的最近顺序；空查询列出最近若干张） */
export function filterMentionOptions(
  targets: MentionTarget[],
  prefix: string,
  excludeId?: string,
  limit = 6,
): MentionOption[] {
  const key = prefix.trim().toLowerCase();
  const out: MentionOption[] = [];
  for (const target of targets) {
    if (excludeId && target.id === excludeId) continue;
    const plain = richToPlain(target.content, { listMarkers: false });
    const flat = plain.replace(/\s+/gu, ' ').trim();
    if (key.length > 0 && !flat.toLowerCase().includes(key)) continue;
    const chars = [...flat];
    out.push({
      id: target.id,
      label: mentionLabel(target.content),
      snippet: chars.length > 48 ? `${chars.slice(0, 48).join('')}…` : flat,
    });
    if (out.length >= limit) break;
  }
  return out;
}