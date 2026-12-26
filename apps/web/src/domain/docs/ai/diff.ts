/** 选区润色的 diff 自实现（M104-08，ADR-0058）：单行按字符（码点）做 LCS，多行按行做 LCS；不引入依赖。
 *  输出合并相邻同类操作；输入过大（超出单元格上限）时退化为整段删 + 整段加，保证最坏耗时可控。 */

export type DiffKind = 'eq' | 'add' | 'del';

export interface DiffOp {
  kind: DiffKind;
  text: string;
}

export interface DiffResult {
  /** char：单行内字符级；line：含换行时按行级（每个 op.text 一行内容） */
  mode: 'char' | 'line';
  ops: DiffOp[];
}

const MAX_CELLS = 4_000_000;

function lcsOps(a: readonly string[], b: readonly string[]): DiffOp[] {
  const n = a.length;
  const m = b.length;
  if (n === 0) return b.length > 0 ? [{ kind: 'add', text: b.join('') }] : [];
  if (m === 0) return a.length > 0 ? [{ kind: 'del', text: a.join('') }] : [];
  if (n * m > MAX_CELLS) {
    return [
      { kind: 'del', text: a.join('') },
      { kind: 'add', text: b.join('') },
    ];
  }
  const cols = m + 1;
  const dp = new Int32Array((n + 1) * cols);
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i * cols + j] = a[i] === b[j] ? dp[(i + 1) * cols + j + 1]! + 1 : Math.max(dp[(i + 1) * cols + j]!, dp[i * cols + j + 1]!);
    }
  }
  const raw: DiffOp[] = [];
  const push = (kind: DiffKind, token: string) => {
    const last = raw[raw.length - 1];
    if (last && last.kind === kind) last.text += token;
    else raw.push({ kind, text: token });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push('eq', a[i]!);
      i += 1;
      j += 1;
    } else if (dp[(i + 1) * cols + j]! >= dp[i * cols + j + 1]!) push('del', a[i++]!);
    else push('add', b[j++]!);
  }
  while (i < n) push('del', a[i++]!);
  while (j < m) push('add', b[j++]!);
  return raw;
}

/** 对比原文与改写；注意行级模式每个 op.text 是若干整行（以 \n 合并），展示端按 \n 拆行标色 */
export function diffText(before: string, after: string): DiffResult {
  if (before === after) return { mode: before.includes('\n') ? 'line' : 'char', ops: before.length > 0 ? [{ kind: 'eq', text: before }] : [] };
  if (before.includes('\n') || after.includes('\n')) {
    const a = before.length > 0 ? before.split('\n') : [];
    const b = after.length > 0 ? after.split('\n') : [];
    const ops = lcsOps(
      a.map((line) => `${line}\n`),
      b.map((line) => `${line}\n`),
    );
    return { mode: 'line', ops };
  }
  return { mode: 'char', ops: lcsOps(Array.from(before), Array.from(after)) };
}

/** 行级结果按行展开（保留首尾空行语义），供浮层逐行渲染 */
export function diffLines(ops: readonly DiffOp[]): DiffOp[] {
  const lines: DiffOp[] = [];
  for (const op of ops) {
    const pieces = op.text.split('\n');
    const count = op.text.endsWith('\n') ? pieces.length - 1 : pieces.length;
    for (let i = 0; i < count; i += 1) lines.push({ kind: op.kind, text: pieces[i] ?? '' });
  }
  return lines;
}