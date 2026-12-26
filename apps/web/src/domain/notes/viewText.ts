/** 笔记正文字符数、标签解析缓存与展示时标签剥离（M101-04 自 view.ts 拆出；纯函数、无 DOM 依赖）。 */
import { parseTags, type TagRef } from '@note/core';
import { richToPlain } from '../rich/richText.ts';

/** 派生结果按正文缓存：上限留足个人笔记规模（上万张），超出时按 FIFO 淘汰最旧条目而非整表清空（避免大库反复抖动） */
const DERIVED_CACHE_LIMIT = 50_000;
const charCountCache = new Map<string, number>();
const tagsCache = new Map<string, TagRef[]>();
const uniqueTagsCache = new Map<string, TagRef[]>();
const splitCache = new Map<string, { body: string; tags: TagRef[] }>();

function memoPut<V>(map: Map<string, V>, key: string, value: V): V {
  if (map.size >= DERIVED_CACHE_LIMIT) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
  return value;
}

/** 正文字数：按可见纯文本去掉空白后的字符数（不计富文本标记与列表前缀，与侧栏「万字」口径一致） */
export function noteCharCount(content: string): number {
  const hit = charCountCache.get(content);
  if (hit !== undefined) return hit;
  const plain = richToPlain(content, { listMarkers: false }).replace(/\s+/gu, '');
  // 按码点数（与 [...plain].length 同口径）计数，不为整段正文分配数组
  let count = 0;
  for (let i = 0; i < plain.length; i += 1) {
    const code = plain.charCodeAt(i);
    const next = plain.charCodeAt(i + 1);
    if (code >= 0xd800 && code <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) i += 1;
    count += 1;
  }
  return memoPut(charCountCache, content, count);
}

/** 标签解析按正文缓存：同一张笔记的标签只在内容变化时重算（多张笔记共享同一正文也命中） */
export function cachedParseTags(content: string): TagRef[] {
  const hit = tagsCache.get(content);
  if (hit) return hit;
  return memoPut(tagsCache, content, parseTags(content));
}

/** 去重后的标签（按首次出现顺序，key 去重）；供计数、标签树、筛选等派生复用，避免每次新建 Set 去重 */
export function cachedUniqueTags(content: string): TagRef[] {
  const hit = uniqueTagsCache.get(content);
  if (hit) return hit;
  const raw = cachedParseTags(content);
  if (raw.length <= 1) return memoPut(uniqueTagsCache, content, raw);
  const seen = new Set<string>();
  const out: TagRef[] = [];
  for (const ref of raw) {
    if (seen.has(ref.key)) continue;
    seen.add(ref.key);
    out.push(ref);
  }
  return memoPut(uniqueTagsCache, content, out);
}

/**
 * 笔记展示用：把正文里的 `#标签` 剥离出来，交给笔记顶部胶囊行（标签去重保序）。
 * 剥离时连同标签后紧跟的一个空格 / 独占行时的换行一起移除，避免正文留下空洞；多行结构保留。
 */
export function splitCardTags(content: string): { body: string; tags: TagRef[] } {
  const hit = splitCache.get(content);
  if (hit) return hit;
  const refs = cachedParseTags(content);
  let result: { body: string; tags: TagRef[] };
  if (refs.length === 0) {
    result = { body: content, tags: [] };
  } else {
    let body = '';
    let pos = 0;
    for (const ref of refs) {
      let end = ref.end;
      if (content[end] === ' ') end += 1;
      else if (content[end] === '\n' && (ref.start === 0 || content[ref.start - 1] === '\n')) end += 1;
      body += content.slice(pos, ref.start);
      pos = end;
    }
    body += content.slice(pos);
    body = body
      .split('\n')
      .map((line) => line.replace(/[ \t]+$/g, ''))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    // 直接对已解析的 refs 去重保序，避免再完整解析一遍标签
    const tags: TagRef[] = [];
    const seen = new Set<string>();
    for (const ref of refs) {
      if (seen.has(ref.key)) continue;
      seen.add(ref.key);
      tags.push(ref);
    }
    result = { body, tags };
  }
  return memoPut(splitCache, content, result);
}