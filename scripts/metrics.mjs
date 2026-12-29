#!/usr/bin/env node
/**
 * 生成 .metrics/agent-log.md（pnpm metrics）或近 7 天周报 .metrics/week.md（pnpm metrics --week）；
 * 本地按需报告，已 gitignore，不入库。
 * 数据源：git 提交历史（numstat + subject）、docs/tasks 下任务卡当前内容、本地偏差账本 .metrics/deviations.json、
 * docs 活文档行数（预算见 scripts/verify/docs-facts-lib.mjs）。
 * 纯计算在 scripts/metrics-lib.mjs 与 scripts/deviation-ledger-lib.mjs（可单测）；本文件只负责取数与写盘。
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasBigCardNote, parseChecklist } from './close-card-lib.mjs';
import { parseCostLine } from './cost-ledger-lib.mjs';
import { normalizeLedger } from './deviation-ledger-lib.mjs';
import { parseHeader } from './git-hooks-lib.mjs';
import { buildCardRows, renderMarkdown, renderWeeklyMarkdown, summarize } from './metrics-lib.mjs';
import { LIVE_DOC_LIMITS } from './verify/docs-facts-lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
const week = process.argv.includes('--week');

const localDate = (d = new Date()) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

function parseCommits() {
  const raw = git(['log', '--reverse', '--date=short', '--format=@@@%H\x1f%ad\x1f%s', '--numstat', '-M']);
  const commits = [];
  let current = null;
  for (const line of raw.split('\n')) {
    if (line.startsWith('@@@')) {
      const [hash, date, subject] = line.slice(3).split('\x1f');
      current = { hash, date, subject: subject ?? '', files: [], type: parseHeader(subject ?? '').type };
      commits.push(current);
      continue;
    }
    if (!current || !line.trim()) continue;
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    const additions = parts[0] === '-' ? 0 : Number(parts[0]) || 0;
    const deletions = parts[1] === '-' ? 0 : Number(parts[1]) || 0;
    current.files.push({ path: parts.slice(2).join('\t'), additions, deletions });
  }
  return commits;
}

function parseAddedCards() {
  const raw = git(['log', '--diff-filter=A', '--reverse', '--format=@@@%H', '--name-only', '--', 'docs/tasks']);
  const map = {};
  let hash = null;
  for (const line of raw.split('\n')) {
    if (line.startsWith('@@@')) {
      hash = line.slice(3).trim();
      continue;
    }
    const m = /^docs\/tasks\/(M\d+-\d+)-[^/]+\.md$/.exec(line.trim());
    if (m && hash && !map[m[1]]) map[m[1]] = hash;
  }
  return map;
}

function readCards() {
  const dirs = [join(root, 'docs', 'tasks'), join(root, 'docs', 'tasks', 'archive')];
  const cards = [];
  const entries = dirs.flatMap((d) => (existsSync(d) ? readdirSync(d).map((f) => ({ dir: d, file: f })) : []));
  for (const { dir, file } of entries) {
    const m = /^(M\d+-\d+)-[^/]+\.md$/.exec(file);
    if (!m) continue;
    const src = readFileSync(join(dir, file), 'utf8');
    const titleMatch = src.match(/^#\s+.+?·\s*(.+)$/m);
    const { checked, unchecked } = parseChecklist(src);
    cards.push({
      id: m[1],
      title: titleMatch ? titleMatch[1].trim() : file.replace(/\.md$/, ''),
      checked,
      unchecked: unchecked.length,
      bigNote: hasBigCardNote(src),
      cost: parseCostLine(src),
    });
  }
  return cards;
}

function readLedger() {
  const p = join(root, '.metrics', 'deviations.json');
  if (!existsSync(p)) return normalizeLedger(null);
  try {
    return normalizeLedger(JSON.parse(readFileSync(p, 'utf8')));
  } catch {
    return normalizeLedger(null);
  }
}

/** 活文档行数（不含任务卡 / ADR / archive），与 docs-facts 的预算口径一致 */
function readDocBudget() {
  let lines = 0;
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'archive' || entry.name === 'tasks' || entry.name === 'adr') continue;
        walk(full);
      } else if (entry.name.endsWith('.md')) {
        lines += readFileSync(full, 'utf8').split('\n').length;
      }
    }
  };
  const docsDir = join(root, 'docs');
  if (existsSync(docsDir)) walk(docsDir);
  return { lines, budget: LIVE_DOC_LIMITS.lines };
}

const commits = parseCommits();
const rows = buildCardRows({ cards: readCards(), commits, addedCards: parseAddedCards() });
const ledger = readLedger();
const docBudget = readDocBudget();

if (week) {
  const today = localDate();
  const out = renderWeeklyMarkdown({ commits, rows, ledger, today, docBudget });
  const outPath = join(root, '.metrics', 'week.md');
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, out);
  console.log(
    `METRICS_OK（周报）：最近 7 天摘要（截至 ${today}）写入 .metrics/week.md（不入库；活文档 ${docBudget.lines}/${docBudget.budget} 行）。`,
  );
} else {
  const summary = summarize(commits, rows);
  const latestDate = commits.at(-1)?.date ?? '—';
  const out = renderMarkdown({ rows, summary, latestDate, ledger, docBudget, commits });
  const outPath = join(root, '.metrics', 'agent-log.md');
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, out);
  console.log(
    `METRICS_OK：${summary.cards} 张卡 / ${summary.commits} 个提交；有效改动中位 ${summary.medianFiles} 文件 / ${summary.medianLines} 行；单卡提交 ${summary.singleCardRate}/${summary.cards}；逃逸缺陷 ${summary.escaped}；S 快线 ${summary.sCommits.length}（超阈值 ${summary.sOverLimit.length}）；报告写入 .metrics/agent-log.md（不入库；活文档 ${docBudget.lines}/${docBudget.budget} 行）。`,
  );
}
