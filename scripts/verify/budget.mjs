#!/usr/bin/env node
/**
 * 前端首屏预算（pnpm verify:budget）。M0 阈值：
 *   JS gzip ≤ 200 KB，CSS gzip ≤ 15 KB；Worker bundle 在 deploy dry-run 中另行检查。
 * 依据：v3.0 §8 性能预算；超标先看是否引入了新的运行时依赖。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const ASSETS = join(process.cwd(), 'apps/web/dist/assets');
const LIMITS = { js: 200 * 1024, css: 15 * 1024 };

let files;
try {
  files = readdirSync(ASSETS);
} catch {
  console.error('BUDGET_NO_DIST: 找不到 apps/web/dist/assets；修复：先运行 `pnpm build`（verify 已包含）。');
  process.exit(1);
}

const totals = { js: 0, css: 0 };
for (const f of files) {
  const full = join(ASSETS, f);
  if (!statSync(full).isFile()) continue;
  const gz = gzipSync(readFileSync(full)).length;
  if (f.endsWith('.js')) totals.js += gz;
  else if (f.endsWith('.css')) totals.css += gz;
}
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

let failed = false;
for (const kind of ['js', 'css']) {
  const ok = totals[kind] <= LIMITS[kind];
  console.log(`BUDGET ${kind.toUpperCase()}: ${kb(totals[kind])} / ${kb(LIMITS[kind])} ${ok ? 'OK' : 'OVER'}`);
  if (!ok) failed = true;
}
if (failed) {
  console.error('BUDGET_EXCEEDED: 首屏体积超过 M0 预算；修复：拆分路由/懒加载，或删除不必要的运行时依赖并在 PR 说明体积。');
  process.exit(1);
}
console.log('BUDGET_OK: 首屏体积在预算内。');
