/**
 * 首屏预算纯函数（pnpm verify:budget 与 budget-lib.test.mjs 共用）。
 * 口径：首屏 = Vite manifest 中入口 `index.html` 的静态闭包（入口 chunk、其 `imports` 静态依赖、
 * 各自 `css` 与入口 `assets` 中随启动加载的 worker 脚本）；`dynamicImports` 与懒加载分块不计入首屏，
 * 单列 LAZY 参考。阈值 JS ≤ 240KB、CSS ≤ 30KB（2026-12-24 为文档模块预留空间调高）。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

export const BUDGET_LIMITS = { js: 240 * 1024, css: 30 * 1024 };
export const BUDGET_ENTRY = 'index.html';
/** 首屏入口静态闭包内禁止出现的懒加载产物（ADR-0051/0052）：文档视图/渲染器/编辑器/数学/Mermaid */
export const ENTRY_FORBIDDEN = [/DocsView/i, /components\/docs\//i, /lowlight/i, /katex/i, /mermaid/i];

/** 入口静态闭包覆盖的 manifest key 集合 */
export function entryClosureKeys(manifest, entryKey = BUDGET_ENTRY) {
  if (!manifest[entryKey]) throw new Error(`manifest 缺少入口 ${entryKey}（检查 vite build.manifest 配置）`);
  const seen = new Set();
  const visit = (key) => {
    if (seen.has(key) || !manifest[key]) return;
    seen.add(key);
    for (const dep of manifest[key].imports ?? []) visit(dep);
  };
  visit(entryKey);
  return seen;
}

/** 返回入口闭包中命中禁用模式的 key（空数组 = 通过） */
export function forbiddenEntryKeys(manifest, patterns = ENTRY_FORBIDDEN) {
  return [...entryClosureKeys(manifest)].filter((key) => patterns.some((re) => re.test(key)));
}

function kindOf(file) {
  if (file.endsWith('.js')) return 'js';
  if (file.endsWith('.css')) return 'css';
  return null;
}

function addFile(target, file) {
  if (typeof file !== 'string') return;
  const kind = kindOf(file);
  if (kind) target[kind].add(file);
}

/**
 * @param {Record<string, { file?: string, isEntry?: boolean, imports?: string[], css?: string[], assets?: string[] }>} manifest
 * @param {string} [entryKey]
 */
export function budgetFiles(manifest, entryKey = BUDGET_ENTRY) {
  const entry = manifest[entryKey];
  if (!entry) throw new Error(`manifest 缺少入口 ${entryKey}（检查 vite build.manifest 配置）`);
  const first = { js: new Set(), css: new Set() };
  const visited = new Set([entryKey]);
  const visit = (key) => {
    const chunk = manifest[key];
    if (!chunk) return;
    addFile(first, chunk.file);
    for (const css of chunk.css ?? []) addFile(first, css);
    for (const dep of chunk.imports ?? []) {
      if (visited.has(dep)) continue;
      visited.add(dep);
      visit(dep);
    }
  };
  visit(entryKey);
  for (const asset of entry.assets ?? []) addFile(first, asset);

  const lazy = { js: new Set(), css: new Set() };
  for (const [key, chunk] of Object.entries(manifest)) {
    if (visited.has(key)) continue;
    addFile(lazy, chunk.file);
    for (const css of chunk.css ?? []) addFile(lazy, css);
  }
  for (const file of [...first.js, ...first.css]) {
    lazy.js.delete(file);
    lazy.css.delete(file);
  }
  return {
    js: [...first.js],
    css: [...first.css],
    lazyJs: [...lazy.js],
    lazyCss: [...lazy.css],
  };
}

/** 对一组相对 dist 的文件求和 gzip 字节数；缺文件时抛出带文件名的错误 */
export function sumGzipBytes(distDir, files) {
  let total = 0;
  for (const file of files) {
    const full = join(distDir, file);
    let raw;
    try {
      raw = readFileSync(full);
    } catch {
      throw new Error(`找不到构建产物 ${file}；先运行 \`pnpm build\``);
    }
    total += gzipSync(raw).length;
  }
  return total;
}
