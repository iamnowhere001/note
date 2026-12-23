/** E4 文案来源守卫：界面层组件不得直接写中文文案，必须从 design/copy.ts（及其分文件）引用。 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC_ROOT = join(import.meta.dirname, '..');
const SCAN_DIRS = ['components', 'views', 'capture'];
const SCAN_FILES = ['App.tsx', 'main.tsx'];
const CJK = /[\u3400-\u9fff]/;

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry) && !/\.(test|spec)\./.test(entry)) out.push(full);
  }
  return out;
}

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
}

describe('界面文案边界（E4）', () => {
  it('components / views / capture / App / main 不直接硬编码中文文案', () => {
    const files = [
      ...SCAN_FILES.map((name) => join(SRC_ROOT, name)),
      ...SCAN_DIRS.flatMap((name) => walk(join(SRC_ROOT, name))),
    ];
    const violations: string[] = [];
    for (const file of files) {
      const code = stripComments(readFileSync(file, 'utf8'));
      code.split('\n').forEach((line, index) => {
        if (CJK.test(line)) violations.push(`${relative(SRC_ROOT, file)}:${index + 1}: ${line.trim()}`);
      });
    }
    expect(violations, `发现硬编码中文文案，请迁移到 design/copy.ts：\n${violations.join('\n')}`).toEqual([]);
  });
});
