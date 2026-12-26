#!/usr/bin/env node
/**
 * 文档事实守卫（pnpm verify:docs-facts）：检查文档里手写的事实与仓库现状一致。
 *   1) ADR 编号连续、overview §7 全收录、README/ROADMAP 的 ADR 范围与最大编号一致
 *   2) 任务卡索引与文件一一对应，活区 ≤ 3 张
 *   3) 文档里写死的首屏体积与 dist 实测一致（不写数字则跳过）
 *   4) 活文档体量上限 + 活文档总量预算（防止上下文继续膨胀）
 * 纯函数在 docs-facts-lib.mjs（可单测）。
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { BUDGET_ENTRY, budgetFiles, sumGzipBytes } from './budget-lib.mjs';
import { adrNumbers, checkAdrFacts, checkBudgetClaims, checkDocSizes, checkLiveDocBudget, checkTaskIndex } from './docs-facts-lib.mjs';

const ROOT = process.cwd();
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const errors = [];

const adrFiles = readdirSync(join(ROOT, 'docs', 'adr')).filter((f) => f.endsWith('.md'));
errors.push(
  ...checkAdrFacts({
    adrNums: adrNumbers(adrFiles),
    overview: read('docs/architecture/overview.md'),
    docsIndex: read('docs/README.md'),
    roadmap: read('docs/ROADMAP.md'),
  }),
);

const tasksDir = join(ROOT, 'docs', 'tasks');
const archiveDir = join(tasksDir, 'archive');
const rootCards = readdirSync(tasksDir).filter((f) => /^M\d+-\d+-.+\.md$/.test(f));
const archiveCards = existsSync(archiveDir) ? readdirSync(archiveDir).filter((f) => /^M\d+-\d+-.+\.md$/.test(f)) : [];
errors.push(...checkTaskIndex({ indexText: read('docs/tasks/README.md'), rootCards, archiveCards }));

let actualBudget = null;
const manifestPath = join(ROOT, 'apps/web/dist/manifest.json');
if (existsSync(manifestPath)) {
  try {
    const dist = join(ROOT, 'apps/web/dist');
    const split = budgetFiles(JSON.parse(readFileSync(manifestPath, 'utf8')), BUDGET_ENTRY);
    actualBudget = {
      js: sumGzipBytes(dist, split.js) / 1024,
      css: sumGzipBytes(dist, split.css) / 1024,
    };
  } catch {
    actualBudget = null;
  }
}
const claimDocs = ['docs/ROADMAP.md', 'docs/README.md', 'docs/architecture/overview.md', 'README.md']
  .filter((f) => existsSync(join(ROOT, f)))
  .map((f) => [f, read(f)]);
errors.push(...checkBudgetClaims(Object.fromEntries(claimDocs), actualBudget));

const docLines = {};
const walk = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'archive') continue;
      walk(full);
    } else if (entry.name.endsWith('.md')) {
      docLines[relative(ROOT, full).split('\\').join('/')] = readFileSync(full, 'utf8').split('\n').length;
    }
  }
};
walk(join(ROOT, 'docs'));
errors.push(...checkDocSizes(docLines));
errors.push(...checkLiveDocBudget(docLines));

if (errors.length > 0) {
  console.error(errors.map((e) => `DOCS_FACTS: ${e}`).join('\n'));
  console.error(`\nDOCS_FACTS_FAILED: 共 ${errors.length} 条文档事实不一致，按上面逐条修复。`);
  process.exit(1);
}
console.log(
  `DOCS_FACTS_OK: ADR ${adrFiles.length} 篇、任务卡 活区 ${rootCards.length} + 归档 ${archiveCards.length}、文档体量上限 / 活文档总量预算与首屏声明一致${actualBudget ? '' : '（无 dist，跳过首屏声明核对）'}。`,
);
