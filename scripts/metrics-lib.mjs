/**
 * Agent 质量度量报告（pnpm metrics → 本地 .metrics/agent-log.md / --week → .metrics/week.md，不入库）的纯函数库。
 * 数据全部来自 git、任务卡当前内容与本地偏差账本（.metrics/deviations.json），不手工填写；不采集 token（无法自动获得）。
 */
import { pendingDeviations } from './deviation-ledger-lib.mjs';
import { isTestPath } from './git-hooks-lib.mjs';

const ATTRIBUTED_TYPES = new Set(['feat', 'fix', 'perf', 'refactor']);
const isShortMark = (subject) => /\[S\]/.test(subject ?? '');

const DOC_LIKE =
  /^(docs\/|\.screenshots\/|deploy\/|test-results\/|playwright-report\/)|\.md$|-snapshots\/|^pnpm-lock\.yaml$/;

import { summarizeCost } from './cost-ledger-lib.mjs';

export function isEffectiveFile(path) {
  return !DOC_LIKE.test(path);
}

export function effectiveChanges(files) {
  const eff = files.filter((f) => isEffectiveFile(f.path));
  return { files: eff.length, lines: eff.reduce((n, f) => n + f.additions + f.deletions, 0) };
}

export function median(nums) {
  if (nums.length === 0) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

export function extractCardIds(text) {
  const ids = new Set();
  for (const m of String(text).matchAll(/\bM\d+-\d+\b/g)) ids.add(m[0]);
  return [...ids].sort();
}

function dayNumber(dateStr) {
  return Math.round(new Date(`${dateStr}T00:00:00Z`).getTime() / 86400000);
}

function daysBetween(a, b) {
  return dayNumber(b) - dayNumber(a);
}

/**
 * 构建每张任务卡的度量行。
 * @param {{ cards: Array<{id:string,title:string,checked:number,unchecked:number}>, commits: Array<{hash:string,date:string,subject:string,files:Array<{path:string,additions:number,deletions:number}>, type:string|null}>, addedCards: Record<string,string> }} input
 */
export function buildCardRows({ cards, commits, addedCards }) {
  const byId = new Map();
  for (const c of commits) {
    const ids = new Set(extractCardIds(c.subject));
    for (const id of ids) {
      if (!byId.has(id)) byId.set(id, []);
      byId.get(id).push(c);
    }
  }
  const commitByHash = new Map(commits.map((c) => [c.hash, c]));
  const rows = [];
  for (const card of cards) {
    const addHash = addedCards[card.id];
    const mentioned = byId.get(card.id) ?? [];
    const primaryHash = addHash ?? mentioned[0]?.hash;
    const primary = primaryHash ? commitByHash.get(primaryHash) : null;
    if (!primary) {
      rows.push({ ...card, date: '—', hash: '—', commitCount: 0, files: 0, lines: 0, singleCard: null, escaped: 0 });
      continue;
    }
    const cardIdsInPrimary = extractCardIds(primary.subject);
    // true=主提交只引用本卡；false=同提交还引用了别的卡；null=提交信息没标卡号（无法判断）
    const singleCard =
      cardIdsInPrimary.length === 0 ? null : cardIdsInPrimary.length === 1 && cardIdsInPrimary[0] === card.id;
    const related = new Set([primary.hash, ...mentioned.map((c) => c.hash)]);
    let files = 0;
    let lines = 0;
    for (const h of related) {
      const eff = effectiveChanges(commitByHash.get(h)?.files ?? []);
      files += eff.files;
      lines += eff.lines;
    }
    // 逃逸缺陷只认「7 天内的 fix 提交明确引用了该卡号」；不按文件重叠推断（大提交会让重叠失真）
    const escaped = commits.filter(
      (c) =>
        c.type === 'fix' &&
        c.hash !== primary.hash &&
        c.date >= primary.date &&
        daysBetween(primary.date, c.date) <= 7 &&
        extractCardIds(c.subject).includes(card.id),
    ).length;
    rows.push({
      ...card,
      date: primary.date,
      hash: primary.hash.slice(0, 7),
      commitCount: related.size,
      files,
      lines,
      singleCard,
      escaped,
    });
  }
  return rows.sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date)));
}

/** 全局汇总：提交规模、单卡提交比例、7 天内回归修复数 */
export function summarize(commits, rows) {
  const perCommit = commits.map((c) => ({ ...c, ...effectiveChanges(c.files), cardIds: extractCardIds(c.subject) }));
  const sized = perCommit.filter((c) => c.files > 0);
  const multiCard = sized.filter((c) => c.cardIds.length > 1).length;
  const release = perCommit.filter((c) => /^chore\(release\)/.test(c.subject)).length;
  const attributed = perCommit.filter((c) => ATTRIBUTED_TYPES.has(c.type));
  const sCommits = attributed.filter((c) => isShortMark(c.subject));
  const bigCards = rows.filter((r) => r.files > 25 || r.lines > 1500);
  return {
    commits: sized.length,
    otherCommits: perCommit.length - sized.length,
    medianFiles: median(sized.map((c) => c.files)),
    medianLines: median(sized.map((c) => c.lines)),
    multiCard,
    release,
    cards: rows.length,
    escaped: rows.reduce((n, r) => n + r.escaped, 0),
    singleCardRate: rows.filter((r) => r.singleCard === true).length,
    unmarked: rows.filter((r) => r.singleCard === null).length,
    sCommits,
    sOverLimit: sCommits.filter((c) => c.files > 3 || c.lines > 100),
    uncarded: attributed.filter((c) => !isShortMark(c.subject) && c.cardIds.length === 0),
    bigCommits: sized.filter((c) => c.files > 25 || c.lines > 1500).length,
    bigCards: bigCards.length,
    bigCardsNoNote: bigCards.filter((r) => !r.bigNote).length,
  };
}

function cell(text) {
  return String(text).replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function commitLine(c) {
  return `| ${c.date} | ${String(c.hash).slice(0, 7)} | ${cell(c.subject)} | ${c.files} | ${c.lines} |`;
}

function listOrNone(items, fmt, emptyNote) {
  if (!items || items.length === 0) return [`- ${emptyNote}`];
  return items.map(fmt);
}

/** 成本台账段（E3）：只统计卡头带「成本自报」行的卡 */
export function renderCostSection(rows) {
  const cost = summarizeCost(rows);
  const out = ['## 成本台账（E3）', ''];
  out.push(
    `> 任务卡卡头自报「轮次 / 返工 / 模型」，不采集 token；已记录 ${cost.recorded} 张，未记录 ${cost.missing} 张；平均 ${cost.avgTurns} 轮 / 卡。`,
  );
  out.push('');
  if (cost.recorded === 0) {
    out.push('- 暂无成本自报行');
    return out;
  }
  out.push('| 卡类型 | 张数 | 总轮次 | 总返工 |');
  out.push('|---|---|---|---|');
  for (const g of cost.topTypes) out.push(`| ${g.type} | ${g.cards} | ${g.turns} | ${g.rework} |`);
  const priced = rows.filter((r) => r.cost && typeof r.cost.turns === 'number');
  out.push('');
  out.push('| 任务卡 | 标题 | 轮次 | 返工 | 模型 |');
  out.push('|---|---|---|---|---|');
  for (const r of [...priced].sort((a, b) => b.cost.turns - a.cost.turns).slice(0, 15)) {
    out.push(`| ${r.id} | ${cell(r.title).slice(0, 26)} | ${r.cost.turns} | ${r.cost.rework} | ${r.cost.model} |`);
  }
  if (priced.length > 15) out.push(`\n只列轮次最多的 15 张；另有 ${priced.length - 15} 张。`);
  return out;
}

/** 偏差账本段（G3）：本地账本未清零条目 + 任务卡当前未勾项（含历史） */
export function renderDeviationSection({ ledger, rows }) {
  const pending = ledger ? pendingDeviations(ledger) : [];
  const uncheckedCards = rows.filter((r) => r.unchecked > 0);
  const uncheckedTotal = uncheckedCards.reduce((n, r) => n + r.unchecked, 0);
  const out = [];
  out.push('## 偏差账本（G3）');
  out.push('');
  out.push('| 指标 | 值 |');
  out.push('|---|---|');
  out.push(`| 账本未清零偏差（--force 收尾） | ${pending.length} 项 |`);
  out.push(`| 任务卡当前未勾验收（含历史） | ${uncheckedCards.length} 张 / ${uncheckedTotal} 项 |`);
  out.push('');
  out.push(
    '未清零清单（`pnpm close-card --clear-deviation <卡ID> --note "<处理说明>"` 清零；≥ 2 项时下一张卡无法收尾）：',
  );
  out.push('');
  out.push(...listOrNone(pending, (p) => `- ${p.card}（${p.date}，${p.kind}）：${p.items.join('；') || '—'}`, '无'));
  out.push('');
  out.push('历史验收未勾的卡（任务卡当前内容；补验或转已知缺口卡后清零）：');
  out.push('');
  out.push(
    ...listOrNone(
      uncheckedCards.slice(0, 20),
      (r) => `- ${r.id}（${r.date}，未勾 ${r.unchecked} 项）：${cell(r.title)}`,
      '无',
    ),
  );
  if (uncheckedCards.length > 20) out.push(`- … 另有 ${uncheckedCards.length - 20} 张`);
  return out;
}

/** 渲染 agent-log.md（确定性输出：同一 git 历史、任务卡与账本得到同一文本；只写本地 .metrics/，不入库） */
/** 逃逸清单（Q3）：卡合入后 7 天内被 fix 引用卡号的提交，并标出该 fix 是否带回归测试 */
export function buildEscapeList({ rows, commits }) {
  const out = [];
  for (const r of rows) {
    if (!r.escaped || r.date === '—') continue;
    for (const c of commits) {
      const short = c.hash.slice(0, 7);
      if (c.type !== 'fix' || short === r.hash) continue;
      if (!(c.date >= r.date && daysBetween(r.date, c.date) <= 7)) continue;
      if (!extractCardIds(c.subject).includes(r.id)) continue;
      out.push({
        card: r.id,
        title: r.title,
        hash: short,
        date: c.date,
        subject: c.subject,
        hasTest: c.files.some((f) => isTestPath(f.path)),
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.hash.localeCompare(b.hash));
}

export function renderMarkdown({ rows, summary, latestDate, ledger = null, docBudget = null, commits = [] }) {
  const lines = [];
  lines.push('# Agent 质量度量日志');
  lines.push('');
  lines.push('<!-- @generated by `pnpm metrics`（scripts/metrics.mjs）—— 本地按需生成，不入库；改规则改脚本后重跑 -->');
  lines.push('');
  lines.push(
    '> 何时读我：月度回顾、判断哪类卡最贵或返工最多时。本报告由 `pnpm metrics` 从 git 与任务卡重算到 `.metrics/agent-log.md`（已 gitignore），',
  );
  lines.push(
    '> 只覆盖可机检事实（改动规模、单卡提交、验收勾选、7 天内 fix 引用、S 快线、偏差账本）；token 与人工介入原因不采集。',
  );
  lines.push('> 2026-12-19 的手工记录已归档到 `docs/archive/agent-log-2026-12.md`。');
  lines.push('');
  lines.push(`## 汇总（截至 ${latestDate}）`);
  lines.push('');
  lines.push('| 指标 | 值 |');
  lines.push('|---|---|');
  lines.push(`| 开发提交（有效改动 > 0，不含纯文档与发版） | ${summary.commits} |`);
  lines.push(`| 任务卡 | ${summary.cards} |`);
  lines.push(`| 有效改动中位（文件 / 行） | ${summary.medianFiles} / ${summary.medianLines} |`);
  lines.push(
    `| 单卡提交的卡（主提交只引用本卡） | ${summary.singleCardRate}/${summary.cards}（未标卡号 ${summary.unmarked}） |`,
  );
  lines.push(`| 多卡同提交 | ${summary.multiCard} |`);
  lines.push(`| 发版提交 | ${summary.release} |`);
  lines.push(`| 合入后 7 天内被 fix 引用（逃逸缺陷） | ${summary.escaped} |`);
  lines.push(
    `| S 快线提交（[S]） | ${(summary.sCommits ?? []).length}（超阈值 ${(summary.sOverLimit ?? []).length}） |`,
  );
  lines.push(`| 无卡号提交（feat/fix/perf/refactor，含历史） | ${(summary.uncarded ?? []).length} |`);
  lines.push(`| 大提交（> 25 文件或 > 1500 行） | ${summary.bigCommits ?? 0} |`);
  lines.push(
    `| 大卡（> 25 文件或 > 1500 行） | ${summary.bigCards ?? 0}（缺「规模说明」${summary.bigCardsNoNote ?? 0}） |`,
  );
  if (docBudget)
    lines.push(
      `| 活文档行数 / 预算 | ${docBudget.lines}/${docBudget.budget}（${Math.round((docBudget.lines / docBudget.budget) * 100)}%） |`,
    );
  lines.push('');
  lines.push('## S 快线段（F1）');
  lines.push('');
  lines.push('S 档应为 ≤ 3 文件且 ≤ 100 行的可逆小改；下列 S 提交超阈值，提示补卡（不硬拦）：');
  lines.push('');
  const sOver = summary.sOverLimit ?? [];
  if (sOver.length === 0) lines.push('- 无');
  else {
    lines.push('| 日期 | 提交 | 说明 | 有效文件 | 有效行 |');
    lines.push('|---|---|---|---|---|');
    for (const c of sOver) lines.push(commitLine(c));
  }
  lines.push('');
  lines.push('## 大卡清单（> 25 文件或 > 1500 行）');
  lines.push('');
  lines.push(
    `实际规模超阈值 ${summary.bigCards ?? 0} 张（缺「规模说明」${summary.bigCardsNoNote ?? 0} 张；F2 要求新大卡写清为何不拆 / 回滚顺序 / 每步验证）：`,
  );
  lines.push('');
  const bigCards = rows.filter((r) => r.files > 25 || r.lines > 1500);
  if (bigCards.length === 0) lines.push('- 无');
  else {
    lines.push('| 日期 | 任务卡 | 标题 | 有效文件 | 有效行 | 规模说明 |');
    lines.push('|---|---|---|---|---|---|');
    for (const r of [...bigCards].sort((a, b) => b.lines - a.lines).slice(0, 20)) {
      lines.push(`| ${r.date} | ${r.id} | ${cell(r.title)} | ${r.files} | ${r.lines} | ${r.bigNote ? '有' : '缺'} |`);
    }
    if (bigCards.length > 20) lines.push(`\n只列有效行最多的 20 张；另有 ${bigCards.length - 20} 张见任务卡清单。`);
  }
  lines.push('');
  lines.push('## 逃逸清单（7 天内 fix 引用卡号）');
  lines.push('');
  const escapes = buildEscapeList({ rows, commits });
  if (escapes.length === 0) lines.push('- 无');
  else {
    lines.push('| 任务卡 | fix 提交 | 日期 | 说明 | 回归测试 |');
    lines.push('|---|---|---|---|---|');
    for (const e of escapes)
      lines.push(`| ${e.card} | ${e.hash} | ${e.date} | ${cell(e.subject)} | ${e.hasTest ? '有' : '缺'} |`);
    lines.push('', '缺回归测试的 fix 应补用例，或在提交信息写明「无需回归: 原因」；每月清零逃逸。');
  }
  lines.push('');
  lines.push('## 每张任务卡');
  lines.push('');
  lines.push('| 日期 | 任务卡 | 标题 | 主提交 | 提交数 | 有效文件 | 有效行 | 单卡提交 | 验收（勾/总） | 7 天内 fix |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) {
    const title = cell(r.title).length > 26 ? `${cell(r.title).slice(0, 26)}…` : cell(r.title);
    const accept = r.checked + r.unchecked > 0 ? `${r.checked}/${r.checked + r.unchecked}` : '—';
    const single = r.singleCard === null ? '未标' : r.singleCard ? '是' : '否';
    lines.push(
      `| ${r.date} | ${r.id} | ${title} | ${r.hash} | ${r.commitCount} | ${r.files} | ${r.lines} | ${single} | ${accept} | ${r.escaped || '—'} |`,
    );
  }
  lines.push('');
  lines.push(...renderCostSection(rows));
  lines.push('');
  lines.push(...renderDeviationSection({ ledger, rows }));
  lines.push('');
  lines.push('## 月度回顾模板（15 分钟）');
  lines.push('');
  lines.push('1. 哪条红线是本周期人工发现的？→ 补一条守卫或测试。');
  lines.push('2. 哪类任务有效改动超标？→ 拆卡或拆文件。');
  lines.push('3. 有逃逸缺陷的卡，验收清单缺了哪一条？→ 写进同类卡的验收标准。');
  lines.push('');
  return `${lines.join('\n')}`;
}

function shiftDate(dateStr, delta) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/** 渲染最近 N 天周报（F4）：提交 / 卡 / S 档 / 返工 / 大提交 / 无卡提交 / 偏差 / 文档预算 + 三问 */
export function renderWeeklyMarkdown({ commits, rows, ledger = null, today, docBudget = null, windowDays = 7 }) {
  const start = shiftDate(today, -(windowDays - 1));
  const inWindow = (date) => date >= start && date <= today;
  const per = commits
    .filter((c) => inWindow(c.date))
    .map((c) => ({
      ...c,
      ...effectiveChanges(c.files),
      cardIds: extractCardIds(c.subject),
      attributed: ATTRIBUTED_TYPES.has(c.type),
      s: isShortMark(c.subject),
    }));
  const sized = per.filter((c) => c.files > 0);
  const attributed = per.filter((c) => c.attributed);
  const sCommits = attributed.filter((c) => c.s);
  const sOver = sCommits.filter((c) => c.files > 3 || c.lines > 100);
  const uncarded = attributed.filter((c) => !c.s && c.cardIds.length === 0);
  const big = sized.filter((c) => c.files > 25 || c.lines > 1500);
  const rework = attributed.filter((c) => c.type === 'fix' && c.cardIds.length > 0);
  const windowCards = rows.filter((r) => inWindow(r.date));
  const uncheckedCards = windowCards.filter((r) => r.unchecked > 0);
  const escapes = windowCards.reduce((n, r) => n + (r.escaped || 0), 0);
  const pending = ledger ? pendingDeviations(ledger) : [];
  const lines = [];
  lines.push(`# Agent 周报（最近 7 天：${start} → ${today}）`);
  lines.push('');
  lines.push('<!-- @generated by `pnpm metrics --week`（scripts/metrics.mjs）—— 本地按需生成，不入库 -->');
  lines.push('');
  lines.push('| 指标 | 值 |');
  lines.push('|---|---|');
  lines.push(`| 近 7 天提交（有效改动 > 0） | ${sized.length} |`);
  lines.push(
    `| 有效改动中位（文件 / 行） | ${median(sized.map((c) => c.files))} / ${median(sized.map((c) => c.lines))} |`,
  );
  lines.push(`| 本窗口主提交的任务卡 | ${windowCards.length}（验收未勾 ${uncheckedCards.length}） |`);
  lines.push(`| S 快线提交（[S]） | ${sCommits.length}（超阈值 ${sOver.length}） |`);
  lines.push(`| 大提交（> 25 文件或 > 1500 行） | ${big.length} |`);
  lines.push(`| 无卡号提交（feat/fix/perf/refactor） | ${uncarded.length} |`);
  lines.push(`| 返工 fix（引用卡号） | ${rework.length} |`);
  lines.push(`| 7 天内 fix 引用（逃逸缺陷） | ${escapes} |`);
  lines.push(`| 偏差账本未清零 | ${pending.length} 项 |`);
  lines.push(
    `| 活文档行数 / 预算 | ${docBudget ? `${docBudget.lines}/${docBudget.budget}（${Math.round((docBudget.lines / docBudget.budget) * 100)}%）` : '—'} |`,
  );
  lines.push('');
  const detail = (title, items, note) => {
    lines.push(`## ${title}`);
    lines.push('');
    if (items.length === 0) {
      lines.push(`- ${note}`);
    } else {
      for (const c of items)
        lines.push(`- ${String(c.hash).slice(0, 7)} ${c.date} ${cell(c.subject)}（${c.files} 文件 / ${c.lines} 行）`);
    }
    lines.push('');
  };
  detail('S 快线超阈值（提示补卡）', sOver, '无');
  detail('大提交（> 25 文件或 > 1500 行）', big, '无');
  detail('无卡号提交（feat/fix/perf/refactor）', uncarded, '无');
  const cost = summarizeCost(rows);
  lines.push('## 成本台账（E3：哪类卡最贵）');
  lines.push('');
  if (cost.recorded === 0)
    lines.push('- 暂无成本自报行（新卡在卡头写「成本自报：轮次 N / 返工 N / 模型 强|中|便宜」）');
  else {
    lines.push(
      `已记录 ${cost.recorded} 张卡（未记录 ${cost.missing} 张）；平均 ${cost.avgTurns} 轮 / 卡，累计返工 ${cost.totalRework} 轮；按标题关键词归类前 3 最贵：`,
    );
    lines.push('');
    lines.push('| 卡类型 | 张数 | 总轮次 | 总返工 |');
    lines.push('|---|---|---|---|');
    for (const g of cost.topTypes) lines.push(`| ${g.type} | ${g.cards} | ${g.turns} | ${g.rework} |`);
  }
  lines.push('');
  lines.push('## 三问（每周 15 分钟）');
  lines.push('');
  lines.push('1. 哪条规则被绕过？→ 补守卫 / 调整规则或删掉无消费者的规则。');
  lines.push('2. 哪类卡最贵？→ 拆卡或改流程。');
  lines.push('3. 哪篇文档没人读？→ 归档 / 合并 / 删减。');
  lines.push('');
  return `${lines.join('\n')}`;
}
