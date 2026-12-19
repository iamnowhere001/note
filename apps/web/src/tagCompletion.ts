/** 输入框 `#` 标签补全的纯逻辑（v3.0 §3.2）：识别当前标签片段、候选过滤与替换。 */
import { isTagBoundary, isValidTagName, tagNameKey } from '@note/core';

const TAG_CHAR = /[\p{L}\p{N}\p{M}_\-/]/u;

export interface TagToken {
  /** `#` 的下标 */
  start: number;
  /** 当前标签结束位置（含光标后的连续标签字符，接受时整段替换） */
  end: number;
  /** `#` 之后到光标之间的已输入前缀（不含 `#`） */
  prefix: string;
}

/** 光标前是否处于一个标签片段中（`#` 需位于行首/空白/开括号/标点之后） */
export function detectTagToken(value: string, caret: number): TagToken | null {
  if (caret < 0 || caret > value.length) return null;
  let i = caret - 1;
  while (i >= 0) {
    const ch = value[i] as string;
    if (ch === '#') {
      const prev = i === 0 ? '' : (value[i - 1] as string);
      if (!isTagBoundary(prev)) return null;
      const prefix = value.slice(i + 1, caret);
      for (const c of prefix) if (!TAG_CHAR.test(c)) return null;
      let end = caret;
      while (end < value.length && TAG_CHAR.test(value[end] as string)) end += 1;
      return { start: i, end, prefix };
    }
    if (!TAG_CHAR.test(ch)) return null;
    i -= 1;
  }
  return null;
}

export interface TagCandidate {
  key: string;
  name: string;
  count: number;
}

/** 前缀匹配（NFKC + 小写），保持传入顺序（调用方按最近/常用排序） */
export function filterTagCandidates(tags: TagCandidate[], prefix: string, limit = 8): TagCandidate[] {
  const key = tagNameKey(prefix);
  const out: TagCandidate[] = [];
  for (const tag of tags) {
    if (key.length === 0 || tag.key.startsWith(key)) out.push(tag);
    if (out.length >= limit) break;
  }
  return out;
}

/** 是否需要给出「创建新标签」项：前缀非空、合法且没有完全同名候选 */
export function createTagOption(prefix: string, candidates: TagCandidate[]): string | null {
  if (prefix.length === 0) return null;
  if (!isValidTagName(prefix)) return null;
  const key = tagNameKey(prefix);
  return candidates.some((c) => c.key === key) ? null : prefix;
}

/** 用选中的标签名替换当前片段，必要时补一个空格；返回新值与光标位置 */
export function applyTagCompletion(
  value: string,
  token: TagToken,
  name: string,
): { value: string; caret: number } {
  const before = value.slice(0, token.start);
  const after = value.slice(token.end);
  const needsSpace = after.length === 0 || !/^\s/u.test(after);
  const inserted = `#${name}${needsSpace ? ' ' : ''}`;
  return { value: before + inserted + after, caret: before.length + inserted.length };
}
