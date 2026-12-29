#!/usr/bin/env node
/**
 * 任务卡收尾（pnpm close-card <卡ID> --summary "…" --changelog "…" [--force] [--no-changelog] [--dry-run]）。
 * 一次写完三处：任务卡「实际改动与偏差」、docs/tasks/README.md 状态、CHANGELOG.md 顶部 Unreleased。
 * 规则：
 *   - 验收清单有未勾选项时拒绝收尾；确需收尾用 --force，会在卡尾自动记偏差、索引标「已完成（验收未勾 N 项）」。
 *   - CHANGELOG 只写用户可感知的一句话（≤ 2 行，校验见 close-card-lib.validateChangelogLine）；
 *     工程细节（验证/偏差/文件路径）只进任务卡尾注。不写 CHANGELOG 时显式传 --no-changelog。
 *   - 幂等：重复运行不会重复追加；只动 Unreleased 段，不整读/整写 CHANGELOG 其它部分。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  appendCardTail,
  evaluateGate,
  parseChecklist,
  parseTier,
  pointIndexToArchive,
  rewriteLinksForArchive,
  updateIndexStatus,
  upsertChangelog,
  validateChangelogLine,
  validateTierArtifacts,
} from './close-card-lib.mjs';

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const force = argv.includes('--force');
const noChangelog = argv.includes('--no-changelog');
const valueOf = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? (argv[i + 1] ?? '') : null;
};
const summary = valueOf('--summary') ?? '';
const changelogArg = valueOf('--changelog');
const id = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--summary' && argv[i - 1] !== '--changelog');

if (!id) {
  console.error('用法：pnpm close-card <卡ID> --summary "<卡尾注，≤ 3 行>" --changelog "<用户可感知一句话>" [--force] [--no-changelog] [--dry-run]');
  process.exit(1);
}

const root = process.cwd();
const tasksDir = join(root, 'docs', 'tasks');
const archiveDir = join(tasksDir, 'archive');
const findCard = (dir) => (existsSync(dir) ? readdirSync(dir).find((f) => f.toLowerCase().startsWith(`${id.toLowerCase()}-`)) : undefined);
const fileName = findCard(tasksDir) ?? findCard(archiveDir);
if (!fileName) {
  console.error(`找不到任务卡：docs/tasks/${id}-*.md（含 archive/）`);
  process.exit(1);
}
const archivedAlready = !findCard(tasksDir) && Boolean(findCard(archiveDir));
const cardPath = join(archivedAlready ? archiveDir : tasksDir, fileName);
const cardSrc = readFileSync(cardPath, 'utf8');
const titleMatch = cardSrc.match(/^#\s+.+?·\s*(.+)$/m);
const title = titleMatch ? titleMatch[1].trim() : fileName.replace(/\.md$/, '');

// 0) L 档产物校验（拆解与验收证据）
const tierIssue = validateTierArtifacts(cardSrc);
if (tierIssue && !force) {
  console.error(`CLOSE_CARD_BLOCKED：${tierIssue}`);
  console.error('处理：补齐后重跑；确需跳过用 --force（卡尾记偏差）；流程见 docs/architecture/task-execution-flow.md。');
  process.exit(1);
}

// 1) 验收清单校验（未勾选拒绝收尾）
const { checked, unchecked } = parseChecklist(cardSrc);
if (unchecked.length > 0 && !force) {
  console.error(`CLOSE_CARD_BLOCKED：任务卡还有 ${unchecked.length} 项验收未勾选（已勾 ${checked} 项）：`);
  for (const item of unchecked) console.error(`  - [ ] ${item}`);
  console.error('处理：逐项勾选后重跑；确需带未勾项收尾用 --force（卡尾会记偏差，索引标「已完成（验收未勾 N 项）」）。');
  process.exit(1);
}

// 1.5) 证据门软校验（G1；只提示不拦截）：M/L 卡对照 .metrics/gate.json 与当前 HEAD
const tier = parseTier(cardSrc);
let gate = null;
try {
  gate = JSON.parse(readFileSync(join(root, '.metrics', 'gate.json'), 'utf8'));
} catch {
  gate = null;
}
let head = '';
try {
  head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
} catch {
  head = '';
}
const gateCheck = evaluateGate({ tier, gate, head });
if (gateCheck.warning) process.stderr.write(`GATE_WARN：${gateCheck.warning}\n`);

// 2) CHANGELOG 条目校验（用户语言）
let changelogLine = '';
if (!noChangelog) {
  if (changelogArg === null) {
    console.error('CLOSE_CARD_BLOCKED：缺少 --changelog "<用户可感知的一句话>"（≤ 2 行）；不写 CHANGELOG 请显式加 --no-changelog。');
    process.exit(1);
  }
  const invalid = validateChangelogLine(changelogArg);
  if (invalid) {
    console.error(`CLOSE_CARD_BLOCKED：${invalid}\n示例：--changelog "设置里可以按标签导出 Markdown，导出前可预览范围。"`);
    process.exit(1);
  }
  changelogLine = changelogArg.trim();
}

const cardResult = appendCardTail(cardSrc, summary, { force, uncheckedCount: unchecked.length });
let finalCard = cardResult.content;

// 3) 索引状态
const indexPath = join(root, 'docs', 'tasks', 'README.md');
const indexSrc = readFileSync(indexPath, 'utf8');
const statusOverride = force && unchecked.length > 0 ? `已完成（验收未勾 ${unchecked.length} 项）` : null;
const indexResult = updateIndexStatus(indexSrc, id, { override: statusOverride });

// 4) CHANGELOG Unreleased
const changelogPath = join(root, 'CHANGELOG.md');
const changelogSrc = readFileSync(changelogPath, 'utf8');
const changelogResult = noChangelog
  ? { content: changelogSrc, note: '跳过（--no-changelog）' }
  : upsertChangelog(changelogSrc, { id, title, line: changelogLine });

const finalStatus = indexResult.status ?? '';
if (dryRun) {
  console.log(`[dry-run] ${id} ${title}（验收：已勾 ${checked} / 未勾 ${unchecked.length}）`);
  console.log(`  证据门（软）：${gateCheck.status}${gateCheck.warning ? ` — ${gateCheck.warning}` : ''}`);
  console.log(`  任务卡：${cardResult.changed ? '将追加尾注' : '无变化'}（${fileName}）`);
  console.log(`  索引：${indexResult.note}`);
  console.log(`  CHANGELOG：${changelogResult.note}`);
  if (finalStatus.startsWith('已完成')) console.log(`  归档：${archivedAlready ? '已在 archive/' : `将移入 docs/tasks/archive/${fileName}`}`);
  if (summary) console.log(`  尾注内容：\n${summary.trim().split('\n').map((l) => `    ${l}`).join('\n')}`);
  if (changelogLine) console.log(`  CHANGELOG 条目：${changelogLine.replace(/\n/g, '；')}`);
  process.exit(0);
}

let finalIndex = indexResult.content;
let archiveNote = '未归档（非已完成）';
if (finalStatus.startsWith('已完成') && !archivedAlready) {
  mkdirSync(archiveDir, { recursive: true });
  finalCard = rewriteLinksForArchive(finalCard);
  writeFileSync(cardPath, finalCard);
  renameSync(cardPath, join(archiveDir, fileName));
  const moved = pointIndexToArchive(finalIndex, id, fileName);
  finalIndex = moved.content;
  archiveNote = `已移入 docs/tasks/archive/${fileName}`;
} else if (archivedAlready) {
  archiveNote = '已在 archive/';
}
if (cardResult.changed || archiveNote.startsWith('已移入')) writeFileSync(join(archiveNote.startsWith('已移入') ? archiveDir : cardPath, fileName), finalCard);
if (finalIndex !== indexSrc) writeFileSync(indexPath, finalIndex);
if (changelogResult.content !== changelogSrc) writeFileSync(changelogPath, changelogResult.content);

console.log(
  `CLOSE_CARD_OK ${id}：验收 ${checked} 勾 / ${unchecked.length} 未勾；任务卡${cardResult.changed ? '已追加尾注' : '无变化'}；索引${indexResult.note}；${archiveNote}；CHANGELOG ${changelogResult.note}。`,
);
