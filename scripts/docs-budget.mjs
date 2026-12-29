#!/usr/bin/env node
/**
 * 活文档预算体检（pnpm docs:budget）：列出活文档总量 / 预算占比、最大 10 篇与 90 天未改文档。
 * 口径与 scripts/verify/docs-facts-lib.mjs 一致（不含 docs/tasks、docs/adr、docs/archive）。
 * 规则（治理方案 E1）：达到 90%（> 6480 行）后禁止再上调，只能归档 / 合并 / 删减。
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIVE_DOC_ARCHIVE_RATIO, LIVE_DOC_LIMITS } from './verify/docs-facts-lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['tasks', 'adr', 'archive']);
const DAY = 86400000;
const docs = [];

function lastCommitDate(full) {
  try {
    return execFileSync('git', ['log', '-1', '--format=%cs', '--', full], { cwd: root, encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(full);
    } else if (entry.name.endsWith('.md')) {
      docs.push({
        path: relative(root, full),
        lines: readFileSync(full, 'utf8').split('\n').length,
        lastCommit: lastCommitDate(full),
      });
    }
  }
}

walk(join(root, 'docs'));
const total = docs.reduce((n, d) => n + d.lines, 0);
const pct = Math.round((total / LIVE_DOC_LIMITS.lines) * 100);
const ageDays = (date) => (date ? Math.round((Date.now() - new Date(`${date}T00:00:00Z`).getTime()) / DAY) : null);

console.log(`活文档：${total} 行 / 预算 ${LIVE_DOC_LIMITS.lines} 行（${pct}%）；${docs.length} 篇 / 预算 ${LIVE_DOC_LIMITS.files} 篇`);
const overGuard = pct >= LIVE_DOC_ARCHIVE_RATIO * 100;
console.log(
  overGuard
    ? `⚠ 已达 ${LIVE_DOC_ARCHIVE_RATIO * 100}% 以上：禁止再上调预算，只能归档 / 合并 / 删减（治理方案 E1）`
    : `预算正常（达到 ${LIVE_DOC_ARCHIVE_RATIO * 100}% 后禁止上调，只能归档 / 合并 / 删减）`,
);

console.log('\n最大 10 篇：');
for (const d of [...docs].sort((a, b) => b.lines - a.lines).slice(0, 10)) {
  console.log(`  ${String(d.lines).padStart(5)}  ${d.path}（最近改动 ${d.lastCommit || '—'}）`);
}

const stale = docs.filter((d) => !d.lastCommit || ageDays(d.lastCommit) >= 90).sort((a, b) => b.lines - a.lines);
console.log(`\n90 天未改（${stale.length} 篇，可考虑归档 / 合并 / 删减）：`);
for (const d of stale) console.log(`  ${String(d.lines).padStart(5)}  ${d.path}（最近改动 ${d.lastCommit || '—'}，${ageDays(d.lastCommit) ?? '—'} 天）`);
