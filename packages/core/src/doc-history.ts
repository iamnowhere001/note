/** 本机文档历史公共类型与合并/裁剪规则（ADR-0052）；本地 SQLite 与 Web 内存/回退共用口径。 */
export interface DocHistoryEntry {
  id: number;
  docId: string;
  title: string;
  content: string;
  savedAt: number;
  name: string | null;
}

export const DOC_HISTORY_LIMIT = 30;
export const DOC_HISTORY_MAX_BYTES = 2 * 1024 * 1024;
export const DOC_HISTORY_MERGE_MS = 60_000;
export const DOC_HISTORY_PROTECTED_NEWEST = 10;
export const DOC_HISTORY_SPARSE_STEP = 10;

function utf8Bytes(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i += 1) {
    const code = s.charCodeAt(i);
    if (code < 0x80) n += 1;
    else if (code < 0x800) n += 2;
    else if (code >= 0xd800 && code <= 0xdbff && i + 1 < s.length) {
      const low = s.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        n += 4;
        i += 1;
      } else n += 3;
    } else n += 3;
  }
  return n;
}

function bytesOf(e: DocHistoryEntry): number {
  return utf8Bytes(e.title) + utf8Bytes(e.content) + utf8Bytes(e.name ?? '');
}

/** 落一条快照并返回新列表（最近在前）；不修改入参。id 为负数时视为内存临时条目。 */
export function appendDocHistory(list: readonly DocHistoryEntry[], input: Omit<DocHistoryEntry, 'id' | 'name'> & { id?: number; name?: string | null; forceNew?: boolean }): DocHistoryEntry[] {
  const next = list.map((e) => ({ ...e }));
  const latest = next[0];
  if (latest && latest.content === input.content && latest.title === input.title) return next;
  let working: DocHistoryEntry[];
  if (latest && !input.forceNew && input.savedAt - latest.savedAt >= 0 && input.savedAt - latest.savedAt < DOC_HISTORY_MERGE_MS) {
    working = [{ ...latest, title: input.title, content: input.content, savedAt: input.savedAt }, ...next.slice(1)];
  } else {
    const id = input.id ?? (latest ? Math.min(0, ...next.map((e) => e.id)) - 1 : -1);
    working = [{ id, docId: input.docId, title: input.title, content: input.content, savedAt: input.savedAt, name: input.name ?? null }, ...next];
  }
  const total = working.reduce((sum, e) => sum + bytesOf(e), 0);
  if (working.length <= DOC_HISTORY_LIMIT && total <= DOC_HISTORY_MAX_BYTES) return working;
  let bytes = total;
  while (working.length > DOC_HISTORY_LIMIT || bytes > DOC_HISTORY_MAX_BYTES) {
    const oldest = working.pop()!;
    bytes -= bytesOf(oldest);
  }
  return working.filter((_, i) => i < DOC_HISTORY_PROTECTED_NEWEST || i % DOC_HISTORY_SPARSE_STEP === 0);
}
