/** 搜索框补全（纯函数）：`#` 标签候选与 `has:`/`is:`/`after:`/`before:` 字段候选，整词替换并补空格。 */
import { detectTagToken, filterTagCandidates, type TagCandidate } from '../tags/tagCompletion.ts';

export interface SearchCompletionOption {
  label: string;
  insert: string;
  meta: string;
}

export interface SearchCompletion {
  start: number;
  end: number;
  options: SearchCompletionOption[];
}

const FIELD_OPTIONS: Array<{ token: string; meta: string }> = [
  { token: 'has:image', meta: '仅有图片' },
  { token: 'is:pinned', meta: '置顶' },
  { token: 'after:', meta: '晚于日期' },
  { token: 'before:', meta: '早于日期' },
];

function wordAtCaret(value: string, caret: number): { start: number; end: number; word: string } {
  let start = Math.max(0, Math.min(caret, value.length));
  let end = start;
  while (start > 0 && !/\s/u.test(value[start - 1] ?? '')) start -= 1;
  while (end < value.length && !/\s/u.test(value[end] ?? '')) end += 1;
  return { start, end, word: value.slice(start, end) };
}

export function detectSearchCompletion(
  value: string,
  caret: number,
  tags: TagCandidate[],
  limit = 6,
): SearchCompletion | null {
  const tagToken = detectTagToken(value, caret);
  if (tagToken) {
    const candidates = filterTagCandidates(tags, tagToken.prefix, limit);
    const options = candidates.map((c) => ({
      label: `#${c.name}`,
      insert: `#${c.name}`,
      meta: String(c.count),
    }));
    return options.length > 0 ? { start: tagToken.start, end: tagToken.end, options } : null;
  }
  const { start, end, word } = wordAtCaret(value, caret);
  if (!word || word.startsWith('#')) return null;
  const lower = word.toLowerCase();
  const options = FIELD_OPTIONS.filter((o) => o.token.startsWith(lower) && o.token !== lower)
    .slice(0, limit)
    .map((o) => ({ label: o.token, insert: o.token, meta: o.meta }));
  return options.length > 0 ? { start, end, options } : null;
}

/** 用补全项替换当前词并补一个空格（除非后面已有空白），返回新值与新光标位置 */
export function applySearchCompletion(
  value: string,
  completion: SearchCompletion,
  option: SearchCompletionOption,
): { value: string; caret: number } {
  const after = value.slice(completion.end);
  const inserted = option.insert + (after.length === 0 || !/^\s/u.test(after) ? ' ' : '');
  const next = value.slice(0, completion.start) + inserted + after;
  return { value: next, caret: completion.start + inserted.length };
}

/** 搜索条件的人话标签（结果页与主题页共用） */
export function searchTokenLabel(tok: string): string {
  if (tok.startsWith('#')) return `标签：${tok}`;
  if (tok === 'has:image') return '仅有图片';
  if (tok === 'is:pinned') return '置顶';
  if (tok.startsWith('after:')) return `晚于 ${tok.slice(6)}`;
  if (tok.startsWith('before:')) return `早于 ${tok.slice(7)}`;
  return `含「${tok}」`;
}
