#!/usr/bin/env node
/**
 * 任务卡收尾（pnpm close-card <卡ID> --summary "…" [--dry-run]）。
 * 一次写完三处：任务卡「实际改动与偏差」、docs/tasks/README.md 状态、CHANGELOG.md 顶部 Unreleased。
 * 幂等：重复运行不会重复追加；只动 Unreleased 段，不整读/整写 CHANGELOG 其它部分。
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const summaryIdx = argv.indexOf('--summary');
const id = argv.find((a, i) => !a.startsWith('--') && i !== summaryIdx + 1);
const summary = summaryIdx >= 0 ? argv[summaryIdx + 1] : '';

if (!id) {
  console.error('用法：pnpm close-card <卡ID> --summary "<实际改动与偏差，≤ 3 行>" [--dry-run]');
  process.exit(1);
}

const root = process.cwd();
const tasksDir = join(root, 'docs', 'tasks');
const fileName = readdirSync(tasksDir).find((f) => f.toLowerCase().startsWith(id.toLowerCase() + '-'));
if (!fileName) {
  console.error(`找不到任务卡：docs/tasks/${id}-*.md`);
  process.exit(1);
}

const cardPath = join(tasksDir, fileName);
let card = readFileSync(cardPath, 'utf8');
const titleMatch = card.match(/^#\s+.+?·\s*(.+)$/m);
const title = titleMatch ? titleMatch[1].trim() : fileName.replace(/\.md$/, '');
const sectionMark = '## 实际改动与偏差';
const placeholder = /^（完成后追加.*?）\s*$/m;

let cardChanged = false;
const existing = card.slice(card.indexOf(sectionMark));
if (summary && !existing.includes(summary.trim().split('\n')[0])) {
  if (card.includes(sectionMark)) {
    const head = card.slice(0, card.indexOf(sectionMark) + sectionMark.length);
    const tail = card.slice(card.indexOf(sectionMark) + sectionMark.length).replace(placeholder, '').trimEnd();
    card = `${head}\n\n${tail ? tail + '\n' : ''}${summary.trim()}\n`;
  } else {
    card = `${card.trimEnd()}\n\n${sectionMark}\n\n${summary.trim()}\n`;
  }
  cardChanged = true;
}

// 1) 更新任务卡索引状态
const indexRel = 'docs/tasks/README.md';
const indexPath = join(root, indexRel);
let index = readFileSync(indexPath, 'utf8');
const rowRe = new RegExp(`^(\\| \\[${id}\\]\\([^)]+\\) \\| [^|]+ \\| )([^|]+)( \\|)$`, 'm');
const row = index.match(rowRe);
let statusNote = '未找到索引行（跳过）';
if (row) {
  const prev = row[2].trim();
  const next = prev.startsWith('已完成') ? prev : '已完成';
  if (next !== prev) {
    index = index.replace(rowRe, `$1${next}$3`);
    statusNote = `${prev} → ${next}`;
  } else {
    statusNote = `保持「${prev}」`;
  }
}

// 2) CHANGELOG Unreleased 顶部（### Added 首条）
const changelogPath = join(root, 'CHANGELOG.md');
let changelog = readFileSync(changelogPath, 'utf8');
let changelogNote = '';
const unreleasedAt = changelog.indexOf('## [Unreleased]');
if (unreleasedAt < 0) {
  changelogNote = 'CHANGELOG 无 Unreleased 段（跳过）';
} else {
  const nextVersionAt = changelog.indexOf('\n## ', unreleasedAt + 5);
  const section = changelog.slice(unreleasedAt, nextVersionAt < 0 ? changelog.length : nextVersionAt);
  if (section.includes(`**${id} `)) {
    changelogNote = 'Unreleased 已有该卡条目（跳过）';
  } else {
    const oneLine = (summary || title).replace(/\s*\n+\s*/g, '；').trim();
    const bullet = `- **${id} ${title}**：${oneLine}\n`;
    const addedAt = section.indexOf('### Added');
    if (addedAt >= 0) {
      const afterHeading = section.indexOf('\n', addedAt) + 1;
      const insertAt = unreleasedAt + afterHeading;
      const rest = changelog.slice(insertAt).replace(/^\s*\n/, '');
      changelog = changelog.slice(0, insertAt) + '\n' + bullet + rest;
      changelogNote = 'Unreleased/Added 已追加';
    } else {
      const insertAt = unreleasedAt + '## [Unreleased]\n'.length;
      changelog = `${changelog.slice(0, insertAt)}\n### Added\n\n${bullet}${changelog.slice(insertAt)}`;
      changelogNote = 'Unreleased 新建 Added 并追加';
    }
  }
}

if (dryRun) {
  console.log(`[dry-run] ${id} ${title}`);
  console.log(`  任务卡：${cardChanged ? '将追加尾注' : '无变化'}（${fileName}）`);
  console.log(`  索引：${statusNote}`);
  console.log(`  CHANGELOG：${changelogNote}`);
  if (summary) console.log(`  尾注内容：\n${summary.trim().split('\n').map((l) => '    ' + l).join('\n')}`);
  process.exit(0);
}

if (cardChanged) writeFileSync(cardPath, card);
if (index !== readFileSync(indexPath, 'utf8')) writeFileSync(indexPath, index);
if (existsSync(changelogPath) && changelog !== readFileSync(changelogPath, 'utf8')) writeFileSync(changelogPath, changelog);

console.log(`CLOSE_CARD_OK ${id}：任务卡${cardChanged ? '已追加尾注' : '无变化'}；索引${statusNote}；CHANGELOG ${changelogNote}。`);