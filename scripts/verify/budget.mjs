#!/usr/bin/env node
/**
 * 前端首屏预算（pnpm verify:budget）。M0 阈值：
 *   JS gzip ≤ 240 KB，CSS gzip ≤ 30 KB（`BUDGET_LIMITS`，不随口径变化）；Worker bundle 在 deploy dry-run 中另行检查。
 * 口径：按 Vite manifest（dist/manifest.json）的入口静态闭包统计真实首屏（入口 + 静态 imports + 入口 css/assets），
 * 懒加载分块单独列出仅为参考，不占首屏阈值。
 * 依据：v3.0 §8 性能预算；超标先看是否引入了新的运行时依赖。
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BUDGET_ENTRY, BUDGET_LIMITS, budgetFiles, forbiddenEntryKeys, sumGzipBytes } from './budget-lib.mjs';

const DIST = join(process.cwd(), 'apps/web/dist');
const manifestPath = join(DIST, 'manifest.json');

if (!existsSync(manifestPath)) {
  console.error('BUDGET_NO_MANIFEST: 找不到 apps/web/dist/manifest.json；修复：先运行 `pnpm build`（verify 已包含）。');
  process.exit(1);
}

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
let split;
let forbidden;
try {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  split = budgetFiles(manifest);
  forbidden = forbiddenEntryKeys(manifest);
} catch (err) {
  console.error(`BUDGET_BAD_MANIFEST: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}

let totals;
try {
  totals = {
    js: sumGzipBytes(DIST, split.js),
    css: sumGzipBytes(DIST, split.css),
    lazyJs: sumGzipBytes(DIST, split.lazyJs),
    lazyCss: sumGzipBytes(DIST, split.lazyCss),
  };
} catch (err) {
  console.error(`BUDGET_MISSING_ASSET: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}

let failed = false;
for (const kind of ['js', 'css']) {
  const ok = totals[kind] <= BUDGET_LIMITS[kind];
  console.log(`BUDGET ${kind.toUpperCase()}（首屏）: ${kb(totals[kind])} / ${kb(BUDGET_LIMITS[kind])} ${ok ? 'OK' : 'OVER'}`);
  if (!ok) failed = true;
}
console.log(
  `LAZY（参考）: JS ${kb(totals.lazyJs)}（${split.lazyJs.length} 块） · CSS ${kb(totals.lazyCss)}（${split.lazyCss.length} 块）`,
);
if (forbidden.length > 0) {
  console.error(`BUDGET_EAGER_LAZY: 首屏入口闭包混入按需产物：${forbidden.join('、')}；修复：文档视图/渲染器/编辑器/KaTeX/Mermaid 改为 React.lazy 动态加载`);
  failed = true;
}
if (failed) {
  console.error('BUDGET_EXCEEDED: 首屏体积超过 M0 预算；修复：把非首屏视图改为按需加载，或删除不必要的运行时依赖并在 PR 说明体积。');
  process.exit(1);
}
console.log(`BUDGET_OK: 首屏体积在预算内（入口 ${BUDGET_ENTRY} 静态闭包）。`);
