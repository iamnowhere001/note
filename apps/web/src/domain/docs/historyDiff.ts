/** 本机历史差异（M68-05）：无第三方依赖的「段 + 行」两级 LCS 纯函数，附字数变化与首行预览。 */
import type { DocHistoryEntry } from '@note/sync';

export type DiffType = 'same' | 'add' | 'del';

export interface DiffRow {
  type: DiffType;
  text: string;
}

export type ParaStatus = 'same' | 'changed' | 'add' | 'del';

export interface ParaDiff {
  status: ParaStatus;
  rows: DiffRow[];
}

interface Op<T> {
  type: DiffType;
  value: T;
}

const MAX_LCS_CELLS = 4_000_000;

/** 经典 LCS：相同元素配对，其余按删除/新增输出（去掉公共前后缀以控成本） */
function lcsOps<T>(a: readonly T[], b: readonly T[], key: (v: T) => string): Array<Op<T>> {
  let start = 0;
  while (start < a.length && start < b.length && key(a[start]!) === key(b[start]!)) start += 1;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && key(a[endA - 1]!) === key(b[endB - 1]!)) {
    endA -= 1;
    endB -= 1;
  }
  const out: Array<Op<T>> = [];
  for (let i = 0; i < start; i += 1) out.push({ type: 'same', value: a[i]! });
  const midA = a.slice(start, endA);
  const midB = b.slice(start, endB);
  const n = midA.length;
  const m = midB.length;
  if (n > 0 && m > 0) {
    if (n * m > MAX_LCS_CELLS) {
      for (const v of midA) out.push({ type: 'del', value: v });
      for (const v of midB) out.push({ type: 'add', value: v });
    } else {
      const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
      for (let i = n - 1; i >= 0; i -= 1) {
        for (let j = m - 1; j >= 0; j -= 1) {
          dp[i]![j] = key(midA[i]!) === key(midB[j]!) ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
        }
      }
      let i = 0;
      let j = 0;
      while (i < n && j < m) {
        if (key(midA[i]!) === key(midB[j]!)) {
          out.push({ type: 'same', value: midA[i]! });
          i += 1;
          j += 1;
        } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
          out.push({ type: 'del', value: midA[i]! });
          i += 1;
        } else {
          out.push({ type: 'add', value: midB[j]! });
          j += 1;
        }
      }
      while (i < n) out.push({ type: 'del', value: midA[i++]! });
      while (j < m) out.push({ type: 'add', value: midB[j++]! });
    }
  } else {
    for (const v of midA) out.push({ type: 'del', value: v });
    for (const v of midB) out.push({ type: 'add', value: v });
  }
  for (let i = endA; i < a.length; i += 1) out.push({ type: 'same', value: a[i]! });
  return out;
}

function normNewlines(text: string): string {
  return text.replace(/\r\n/g, '\n');
}

function linesOf(text: string): string[] {
  const norm = normNewlines(text);
  return norm.length === 0 ? [] : norm.split('\n');
}

/** 段落切分：空行（可含空白）分段，丢弃首尾空段 */
export function paragraphsOf(text: string): string[] {
  const norm = normNewlines(text);
  if (norm.trim().length === 0) return [];
  const out: string[] = [];
  let cur: string[] = [];
  for (const line of norm.split('\n')) {
    if (line.trim().length === 0) {
      if (cur.length > 0) {
        out.push(cur.join('\n'));
        cur = [];
      }
    } else {
      cur.push(line);
    }
  }
  if (cur.length > 0) out.push(cur.join('\n'));
  return out;
}

/** 行级差异（LCS）：same/add/del 按行输出 */
export function diffLines(oldText: string, newText: string): DiffRow[] {
  return lcsOps(linesOf(oldText), linesOf(newText), (line) => line).map((op) => ({ type: op.type, text: op.value }));
}

/** 段落级对齐 + 未匹配段落内的行级 LCS：成对改动用行差异展示，其余整段新增/删除 */
export function diffParagraphs(oldText: string, newText: string): ParaDiff[] {
  const a = paragraphsOf(oldText);
  const b = paragraphsOf(newText);
  const ops = lcsOps(a, b, (p) => p);
  const out: ParaDiff[] = [];
  let i = 0;
  while (i < ops.length) {
    const op = ops[i]!;
    if (op.type === 'same') {
      out.push({ status: 'same', rows: op.value.split('\n').map((text) => ({ type: 'same', text })) });
      i += 1;
      continue;
    }
    const dels: string[] = [];
    const adds: string[] = [];
    while (i < ops.length && ops[i]!.type !== 'same') {
      const cur = ops[i]!;
      if (cur.type === 'del') dels.push(cur.value);
      else adds.push(cur.value);
      i += 1;
    }
    const paired = Math.min(dels.length, adds.length);
    for (let k = 0; k < paired; k += 1) out.push({ status: 'changed', rows: diffLines(dels[k]!, adds[k]!) });
    for (let k = paired; k < dels.length; k += 1) out.push({ status: 'del', rows: dels[k]!.split('\n').map((text) => ({ type: 'del', text })) });
    for (let k = paired; k < adds.length; k += 1) out.push({ status: 'add', rows: adds[k]!.split('\n').map((text) => ({ type: 'add', text })) });
  }
  return out;
}

/** 字数变化：新增/删除行文本的字符数（按码点计） */
export function diffStats(diffs: readonly ParaDiff[]): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const p of diffs) {
    for (const r of p.rows) {
      if (r.type === 'add') added += Array.from(r.text).length;
      else if (r.type === 'del') removed += Array.from(r.text).length;
    }
  }
  return { added, removed };
}

/** 列表预览首行：首个非空行，最多 48 字符 */
export function previewLine(content: string): string {
  const first = normNewlines(content)
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.length > 0);
  if (!first) return '';
  const chars = Array.from(first);
  return chars.length > 48 ? `${chars.slice(0, 48).join('')}…` : first;
}

/** 历史条目字数变化（最近在前）：每条与更旧的一条比较，最旧一条与空白比较 */
export function historyDeltas(entries: readonly Pick<DocHistoryEntry, 'content'>[]): Array<{ added: number; removed: number }> {
  return entries.map((entry, idx) => {
    const older = entries[idx + 1]?.content ?? '';
    return diffStats(diffParagraphs(older, entry.content));
  });
}
