#!/usr/bin/env node
/**
 * 任务卡收尾（pnpm close-card <卡ID> --summary "…" --changelog "…" [--force] [--no-changelog] [--dry-run]）。
 * 一次写完三处：任务卡「实际改动与偏差」、docs/tasks/README.md 状态、CHANGELOG.md 顶部 Unreleased。
 * 规则：
 *   - 验收清单有未勾选项时拒绝收尾；确需收尾用 --force，会在卡尾自动记偏差、索引标「已完成（验收未勾 N 项）」。
 *   - CHANGELOG 只写用户可感知的一句话（≤ 2 行，校验见 close-card-lib.validateChangelogLine）；
 *     工程细节（验证/偏差/文件路径）只进任务卡尾注。不写 CHANGELOG 时显式传 --no-changelog。
 *   - 幂等：重复运行不会重复追加；只动 Unreleased 段，不整读/整写 CHANGELOG 其它部分。
 *   - 偏差账本（治理方案 G3）：--force 收尾（未勾验收 / 缺 L 产物）自动记入本地 .metrics/deviations.json；
 *     未清零 ≥ 2 项时拒绝下一张卡收尾。清零：pnpm close-card --clear-deviation <卡ID> --note "<处理说明>"。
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
  validateBigCardArtifacts,
  validateChangelogLine,
  validateTierArtifacts,
} from './close-card-lib.mjs';
import {
  addDeviation,
  clearDeviation,
  emptyLedger,
  evaluateDeviationBlock,
  normalizeLedger,
  pendingDeviations,
} from './deviation-ledger-lib.mjs';

const localDate = (d = new Date()) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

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
const clearCard = valueOf('--clear-deviation');
const clearNote = valueOf('--note');
const VALUE_FLAGS = new Set(['--summary', '--changelog', '--clear-deviation', '--note']);
const id = argv.find((a, i) => !a.startsWith('--') && !VALUE_FLAGS.has(argv[i - 1]));

const root = process.cwd();
const ledgerPath = join(root, '.metrics', 'deviations.json');
const readLedger = () => {
  if (!existsSync(ledgerPath)) return emptyLedger();
  try {
    return normalizeLedger(JSON.parse(readFileSync(ledgerPath, 'utf8')));
  } catch {
    return emptyLedger();
  }
};
const writeLedger = (ledger) => {
  mkdirSync(join(root, '.metrics'), { recursive: true });
  writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
};

// 偏差清零模式：pnpm close-card --clear-deviation <卡ID> --note "<处理说明>"
if (clearCard !== null) {
  const note = (clearNote ?? '').trim();
  if (!note) {
    console.error('CLOSE_CARD_BLOCKED：清零偏差必须带 --note "<处理说明：补齐证据 / 转已知缺口卡 Mxxx>"');
    process.exit(1);
  }
  const cleared = clearDeviation(readLedger(), clearCard, { note, date: localDate() });
  if (!cleared.changed) {
    console.log(`偏差账本：${clearCard} 无未清零条目（无变化）`);
    process.exit(0);
  }
  if (dryRun) {
    console.log(`[dry-run] 偏差账本：将清零 ${clearCard}（${note}）`);
    process.exit(0);
  }
  writeLedger(cleared.ledger);
  console.log(`DEVIATION_CLEARED ${clearCard}：${note}（剩余未清零 ${pendingDeviations(cleared.ledger).length} 项）`);
  process.exit(0);
}

if (!id) {
  console.error(
    '用法：pnpm close-card <卡ID> --summary "<卡尾注，≤ 3 行>" --changelog "<用户可感知一句话>" [--force] [--no-changelog] [--dry-run]',
  );
  console.error('清零偏差：pnpm close-card --clear-deviation <卡ID> --note "<处理说明>"');
  process.exit(1);
}
const tasksDir = join(root, 'docs', 'tasks');
const archiveDir = join(tasksDir, 'archive');
const findCard = (dir) =>
  existsSync(dir) ? readdirSync(dir).find((f) => f.toLowerCase().startsWith(`${id.toLowerCase()}-`)) : undefined;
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
  console.error(
    '处理：补齐后重跑；确需跳过用 --force（卡尾记偏差）；流程见 docs/architecture/task-execution-flow.md。',
  );
  process.exit(1);
}

// 0.5) F2 大卡说明校验（预计 > 25 文件或 > 1500 行 / 跨 ≥ 2 模块须写清为何不拆、回滚顺序、每步验证）
const bigIssue = validateBigCardArtifacts(cardSrc);
if (bigIssue && !force) {
  console.error(`CLOSE_CARD_BLOCKED：${bigIssue}`);
  console.error('处理：补齐「## 规模说明」后重跑；确需跳过用 --force（卡尾与偏差账本记偏差）。');
  process.exit(1);
}

// 1) 验收清单校验（未勾选拒绝收尾）
const { checked, unchecked } = parseChecklist(cardSrc);
if (unchecked.length > 0 && !force) {
  console.error(`CLOSE_CARD_BLOCKED：任务卡还有 ${unchecked.length} 项验收未勾选（已勾 ${checked} 项）：`);
  for (const item of unchecked) console.error(`  - [ ] ${item}`);
  console.error(
    '处理：逐项勾选后重跑；确需带未勾项收尾用 --force（卡尾会记偏差，索引标「已完成（验收未勾 N 项）」）。',
  );
  process.exit(1);
}

// 1.2) 偏差账本门（G3）：未清零偏差 ≥ 2（连续 2 卡未勾）时拒绝下一张卡收尾，先清零再收尾
const ledger = readLedger();
const devBlock = evaluateDeviationBlock(ledger);
if (devBlock.blocked) {
  console.error(
    `CLOSE_CARD_BLOCKED：偏差账本还有 ${devBlock.pending.length} 项未清零（${devBlock.pending.map((p) => p.card).join('、')}）：`,
  );
  for (const p of devBlock.pending)
    console.error(`  - ${p.card}（${p.date}，${p.kind}）：${p.items.join('；') || '—'}`);
  console.error(
    '处理：补齐验收 / 转成「已知缺口」卡后，用 `pnpm close-card --clear-deviation <卡ID> --note "<处理说明>"` 清零，再收尾本卡。',
  );
  process.exit(1);
}

// 1.5) 证据门硬校验（G1；2027-01-02 A2 批准升硬门）：M/L 卡对照 .metrics/gate.json 与当前 HEAD
const tier = parseTier(cardSrc);
let gate = null;
try {
  gate = JSON.parse(readFileSync(join(root, '.metrics', 'gate.json'), 'utf8'));
} catch {
  gate = null;
}
let whitelist = [];
try {
  const raw = JSON.parse(readFileSync(join(root, 'e2e', 'known-fails.json'), 'utf8'));
  whitelist = Array.isArray(raw?.fails) ? raw.fails : [];
} catch {
  whitelist = [];
}
let head = '';
try {
  head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
} catch {
  head = '';
}
const gateCheck = evaluateGate({ tier, gate, head, whitelist, today: localDate() });
if (gateCheck.blocking) {
  // 失败（未列入白名单）一律硬拦，不得 --force；缺失 / 过期可 --force 记偏差
  if (gateCheck.status === 'failed' || !force) {
    console.error(`CLOSE_CARD_BLOCKED：${gateCheck.warning}`);
    console.error(
      gateCheck.status === 'failed'
        ? '处理：修绿后重跑 pnpm verify:full；已知失败写进 e2e/known-fails.json（带卡号与到期日）后重跑；白名单外失败不得 --force。'
        : '处理：收尾前跑一次 pnpm verify:full；确需跳过用 --force（卡尾与偏差账本记偏差）。',
    );
    process.exit(1);
  }
} else if (gateCheck.status === 'whitelisted') {
  process.stderr.write(`GATE_INFO：${gateCheck.warning}\n`);
}

// 2) CHANGELOG 条目校验（用户语言）
let changelogLine = '';
if (!noChangelog) {
  if (changelogArg === null) {
    console.error(
      'CLOSE_CARD_BLOCKED：缺少 --changelog "<用户可感知的一句话>"（≤ 2 行）；不写 CHANGELOG 请显式加 --no-changelog。',
    );
    process.exit(1);
  }
  const invalid = validateChangelogLine(changelogArg);
  if (invalid) {
    console.error(
      `CLOSE_CARD_BLOCKED：${invalid}\n示例：--changelog "设置里可以按标签导出 Markdown，导出前可预览范围。"`,
    );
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

// 1.8) 偏差记账（G3）：--force 收尾（未勾验收 / 缺 L 产物）自动记入本地账本
const forceKind = force
  ? unchecked.length > 0
    ? 'unchecked'
    : tierIssue
      ? 'tier'
      : bigIssue
        ? 'bigcard'
        : gateCheck.blocking
          ? 'gate'
          : null
  : null;
let nextLedger = ledger;
let ledgerNote = '无新增偏差';
if (forceKind) {
  const added = addDeviation(ledger, {
    card: id,
    date: localDate(),
    kind: forceKind,
    items:
      forceKind === 'unchecked'
        ? unchecked
        : [
            forceKind === 'tier'
              ? (tierIssue ?? '')
              : forceKind === 'bigcard'
                ? (bigIssue ?? '')
                : (gateCheck.warning ?? ''),
          ],
  });
  nextLedger = added.ledger;
  ledgerNote = added.added
    ? `已记入偏差账本（${forceKind}，未清零 ${pendingDeviations(nextLedger).length} 项）`
    : '偏差账本已有本卡记录';
}

const finalStatus = indexResult.status ?? '';
if (dryRun) {
  console.log(`[dry-run] ${id} ${title}（验收：已勾 ${checked} / 未勾 ${unchecked.length}）`);
  console.log(`  证据门：${gateCheck.status}${gateCheck.warning ? ` — ${gateCheck.warning}` : ''}`);
  console.log(`  任务卡：${cardResult.changed ? '将追加尾注' : '无变化'}（${fileName}）`);
  console.log(`  索引：${indexResult.note}`);
  console.log(`  偏差账本：${ledgerNote}`);
  console.log(`  CHANGELOG：${changelogResult.note}`);
  if (finalStatus.startsWith('已完成'))
    console.log(`  归档：${archivedAlready ? '已在 archive/' : `将移入 docs/tasks/archive/${fileName}`}`);
  if (summary)
    console.log(
      `  尾注内容：\n${summary
        .trim()
        .split('\n')
        .map((l) => `    ${l}`)
        .join('\n')}`,
    );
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
if (cardResult.changed || archiveNote.startsWith('已移入'))
  writeFileSync(join(archiveNote.startsWith('已移入') ? archiveDir : cardPath, fileName), finalCard);
if (finalIndex !== indexSrc) writeFileSync(indexPath, finalIndex);
if (changelogResult.content !== changelogSrc) writeFileSync(changelogPath, changelogResult.content);
if (nextLedger !== ledger) writeLedger(nextLedger);

console.log(
  `CLOSE_CARD_OK ${id}：验收 ${checked} 勾 / ${unchecked.length} 未勾；任务卡${cardResult.changed ? '已追加尾注' : '无变化'}；索引${indexResult.note}；${archiveNote}；CHANGELOG ${changelogResult.note}；偏差账本${ledgerNote}。`,
);
