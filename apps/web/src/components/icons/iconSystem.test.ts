/** 图标系统守卫（M178-01）：统一 24 网格 / 1.75 描边、调用处尺寸阶梯与光学例外白名单。 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const WEB_SRC = join(import.meta.dirname, '..', '..');
const ICON_DIR = join(WEB_SRC, 'components', 'icons');
const ICON_FILES = ['base.ts', 'Icon.tsx', 'IconRich.tsx', 'IconDocs.tsx', 'IconGlobe.tsx'];
const ALLOWED_SIZES = new Set([10, 12, 14, 16, 18, 20, 24, 40]);

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.tsx$/.test(entry) && !/\.(test|spec)\./.test(entry)) out.push(full);
  }
  return out;
}

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
}

describe('图标系统', () => {
  it('图标基座保持 24 网格与 1.75 描边', () => {
    const source = readFileSync(join(ICON_DIR, 'base.ts'), 'utf8');
    expect(source).toContain('export const ICON_STROKE = 1.75');
    expect(source).toContain("viewBox: '0 0 24 24'");
    expect(source).toContain("strokeLinecap: 'round' as const");
    expect(source).toContain("strokeLinejoin: 'round' as const");
  });

  it('线性图标全部走 base 基座，仅允许 IconCaret 使用填充微图形网格', () => {
    const violations: string[] = [];
    for (const name of ICON_FILES) {
      const raw = readFileSync(join(ICON_DIR, name), 'utf8');
      if (name === 'base.ts') continue;
      const code = stripComments(raw).replace(/export function IconCaret[\s\S]*?\n}\n/, '');
      for (const match of code.matchAll(/viewBox="([^"]+)"/g)) {
        if (match[1] !== '0 0 24 24') violations.push(`${name}: viewBox=${match[1]}`);
      }
      for (const _match of code.matchAll(/<svg[^>]*\bstrokeWidth=/g)) {
        violations.push(`${name}: svg 级 strokeWidth 覆盖（改走 base(size, stroke) 或圆点/孔填充）`);
      }
      for (const match of code.matchAll(/export function (Icon[A-Za-z]+)\(\{ size = (\d+)/g)) {
        if (!ALLOWED_SIZES.has(Number(match[2]))) violations.push(`${name}: ${match[1]} 默认 ${match[2]}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('界面调用处的图标尺寸落在 10 / 12 / 14 / 16 / 18 / 20 / 24 / 40 阶梯（10 仅 Caret）', () => {
    const violations: string[] = [];
    for (const file of walk(WEB_SRC)) {
      if (file.startsWith(ICON_DIR)) continue;
      const code = stripComments(readFileSync(file, 'utf8'));
      for (const match of code.matchAll(/<Icon([A-Za-z]+)\b[^>]*?\bsize=\{(\d+)\}/g)) {
        const icon = match[1]!;
        const size = Number(match[2]);
        if (size === 10 && icon === 'Caret') continue;
        if (!ALLOWED_SIZES.has(size)) {
          violations.push(`${relative(WEB_SRC, file)}: <Icon${icon} size={${size}}>`);
        }
        if (size === 10 && icon !== 'Caret') {
          violations.push(`${relative(WEB_SRC, file)}: <Icon${icon} size={10}> 仅允许 IconCaret 使用`);
        }
      }
    }
    expect(violations, `图标尺寸漂移，请收束到阶梯：\n${violations.join('\n')}`).toEqual([]);
  });

  it('界面不再用 📌 / ✓ 字符充当图标', () => {
    const violations: string[] = [];
    for (const file of walk(WEB_SRC)) {
      if (file.startsWith(ICON_DIR)) continue;
      const code = stripComments(readFileSync(file, 'utf8'));
      if (/\u{1F4CC}|\u2713/u.test(code)) violations.push(relative(WEB_SRC, file));
    }
    expect(violations, `发现字符图标：\n${violations.join('\n')}`).toEqual([]);
  });
});
