#!/usr/bin/env node
/**
 * 生成 .metrics/agent-log.md（pnpm metrics；本地按需报告，已 gitignore，不入库）。
 * 数据源：git 提交历史（numstat + subject）与 docs/tasks 下任务卡当前内容。
 * 纯计算在 scripts/metrics-lib.mjs（可单测）；本文件只负责取数与写盘。
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseChecklist } from './close-card-lib.mjs';
import { parseHeader } from './git-hooks-lib.mjs';
import { buildCardRows, renderMarkdown, summarize } from './metrics-lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });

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
    });
  }
  return cards;
}

const commits = parseCommits();
const rows = buildCardRows({ cards: readCards(), commits, addedCards: parseAddedCards() });
const summary = summarize(commits, rows);
const latestDate = commits.at(-1)?.date ?? '—';
const out = renderMarkdown({ rows, summary, latestDate });
const outPath = join(root, '.metrics', 'agent-log.md');
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, out);
console.log(
  `METRICS_OK：${summary.cards} 张卡 / ${summary.commits} 个提交；有效改动中位 ${summary.medianFiles} 文件 / ${summary.medianLines} 行；单卡提交 ${summary.singleCardRate}/${summary.cards}；逃逸缺陷 ${summary.escaped}；报告写入 .metrics/agent-log.md（不入库）。`,
);
