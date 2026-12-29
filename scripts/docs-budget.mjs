#!/usr/bin/env node
/**
 * 活文档预算体检（pnpm docs:budget）：列出活文档总量 / 预算占比、最大 10 篇、90 天未改文档、缺「最近复核」与超过 6 个月未复核文档。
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

/** 头部前 15 行里的「最近复核：YYYY-MM」；缺失返回 null */
function lastReviewed(text) {
  const m = /最近复核[：:]\s*(\d{4})-(\d{2})/.exec(text.split('\n').slice(0, 15).join('\n'));
  if (!m) return null;
  return { ym: `${m[1]}-${m[2]}`, months: (Number(m[1]) - 2026) * 12 + Number(m[2]) };
}

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(full);
    } else if (entry.name.endsWith('.md')) {
      const text = readFileSync(full, 'utf8');
      docs.push({
        path: relative(root, full),
        lines: text.split('\n').length,
        lastCommit: lastCommitDate(full),
        reviewed: lastReviewed(text),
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

// 最近复核：活文档头部「> 何时读我：…（最近复核：YYYY-MM）」；超过 6 个月（按当前年月算）提示复核
const now = new Date();
const curMonths = (now.getFullYear() - 2026) * 12 + (now.getMonth() + 1);
const missing = docs.filter((d) => !d.reviewed);
console.log(`\n缺「最近复核」标记（${missing.length} 篇，头部写 最近复核：YYYY-MM）：`);
for (const d of missing) console.log(`  ${String(d.lines).padStart(5)}  ${d.path}`);
const staleReview = docs
  .filter((d) => d.reviewed && curMonths - d.reviewed.months > 6)
  .sort((a, b) => a.reviewed.months - b.reviewed.months);
console.log(`\n超过 6 个月未复核（${staleReview.length} 篇）：`);
for (const d of staleReview) console.log(`  ${String(d.lines).padStart(5)}  ${d.path}（最近复核 ${d.reviewed.ym}）`);
