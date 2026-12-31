#!/usr/bin/env node
/**
 * 并行质量门（pnpm verify）：等价于原串行链，但把互不依赖的步骤并发执行以缩短反馈时间。
 *   1) verify:guards（秒级、快速失败，先串行跑完）
 *   2) 并行：test:selfhost / test:release / test:verify / test:close-card / test:hooks / test:metrics /
 *            test:docs-facts / check / test:sync / test:contract / test:desktop / build
 *   3) test:coverage、verify:budget（需要 build 产物，最后串行跑）
 * 输出静音：只在失败时打印该步骤末尾日志；结束时打印每步耗时表。
 * 排障可设 NOTE_VERIFY_SERIAL=1 退回逐个串行执行。
 * 裁剪：pnpm verify:scoped（等价 --scope auto / NOTE_VERIFY_SCOPE=auto）按 git diff 跳过与本次改动无关的步骤
 *       （规则见 scripts/verify-scope-lib.mjs 与 docs/architecture/task-execution-flow.md §3；默认仍全量）。
 *       --list 只打印计划不执行；--base <ref> 指定 diff 基线（默认 HEAD）。
 * CI 的 verify job 可设 NOTE_VERIFY_SKIP_DESKTOP=1 跳过 test:desktop（桌面壳 clippy/test 由独立 rust job 覆盖，Linux 无需重复装 WebKit 依赖）。
 */
import { execFileSync, spawn } from 'node:child_process';
import { ALL_STEPS, selectVerifyScope } from './verify-scope-lib.mjs';

const args = process.argv.slice(2);
const SERIAL = process.env.NOTE_VERIFY_SERIAL === '1';
const SKIP_DESKTOP = process.env.NOTE_VERIFY_SKIP_DESKTOP === '1';
const FAIL_TAIL_LINES = 80;
const scopeIdx = args.indexOf('--scope');
const SCOPE = scopeIdx >= 0 ? args[scopeIdx + 1] : process.env.NOTE_VERIFY_SCOPE || 'full';
const LIST_ONLY = args.includes('--list');
const baseIdx = args.indexOf('--base');
const BASE = baseIdx >= 0 ? args[baseIdx + 1] : 'HEAD';

function gitLines(gitArgs) {
  try {
    return execFileSync('git', gitArgs, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

/** 本次改动路径：相对 BASE 的已跟踪改动 + 未跟踪新文件 */
function changedPaths() {
  return [
    ...new Set([
      ...gitLines(['diff', '--name-only', BASE]),
      ...gitLines(['ls-files', '--others', '--exclude-standard']),
    ]),
  ];
}

const scopePlan = SCOPE === 'auto' ? selectVerifyScope({ changedPaths: changedPaths() }) : null;
const want = (name) => !scopePlan || scopePlan.forceFull || scopePlan.steps.includes(name);

function runStep(name, cmdArgs) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn('pnpm', cmdArgs, { stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
    const chunks = [];
    child.stdout.on('data', (d) => chunks.push(d));
    child.stderr.on('data', (d) => chunks.push(d));
    child.on('error', (err) => {
      resolve({ name, ok: false, ms: Date.now() - started, output: String(err?.message ?? err) });
    });
    child.on('close', (code) => {
      resolve({ name, ok: code === 0, ms: Date.now() - started, output: Buffer.concat(chunks).toString('utf8') });
    });
  });
}

function tail(text, lines = FAIL_TAIL_LINES) {
  const all = text.trimEnd().split('\n');
  return all.slice(-lines).join('\n');
}

function printFailures(results) {
  for (const r of results.filter((x) => !x.ok)) {
    process.stderr.write(`\n✗ ${r.name} 失败（${(r.ms / 1000).toFixed(1)}s）\n`);
    const out = tail(r.output);
    if (out) process.stderr.write(`${out}\n`);
  }
}

function printTable(results) {
  const width = Math.max(...results.map((r) => r.name.length));
  process.stdout.write('\n步骤耗时：\n');
  for (const r of results) {
    process.stdout.write(`  ${r.ok ? '✓' : '✗'} ${r.name.padEnd(width)}  ${(r.ms / 1000).toFixed(1)}s\n`);
  }
}

function printScopePlan() {
  if (!scopePlan) {
    if (LIST_ONLY) {
      process.stdout.write(`全量步骤：${ALL_STEPS.join('、')}\n`);
      process.exit(0);
    }
    return;
  }
  const skipped = Object.keys(scopePlan.skipped);
  if (scopePlan.forceFull) {
    process.stdout.write(`\n范围：全量（${scopePlan.reason}）\n`);
  } else {
    process.stdout.write(
      `\n范围：按改动裁剪（${scopePlan.steps.length}/${ALL_STEPS.length} 步；跳过：${skipped.join('、') || '无'}）\n`,
    );
  }
  if (LIST_ONLY) {
    process.stdout.write(`将运行：${scopePlan.steps.join('、')}\n`);
    if (skipped.length > 0) process.stdout.write(`裁剪记录：跳过 ${skipped.join('、')}（--scope auto）\n`);
    process.exit(0);
  }
}

async function main() {
  const started = Date.now();
  const results = [];

  printScopePlan();

  const guards = await runStep('verify:guards', ['verify:guards']);
  results.push(guards);
  if (!guards.ok) {
    printFailures(results);
    printTable(results);
    process.exit(1);
  }

  const parallel = [
    ['test:selfhost', ['test:selfhost']],
    ['test:release', ['test:release']],
    ['test:verify', ['test:verify']],
    ['test:close-card', ['test:close-card']],
    ['test:hooks', ['test:hooks']],
    ['test:metrics', ['test:metrics']],
    ['test:docs-facts', ['test:docs-facts']],
    ['check', ['check']],
    ['test:sync', ['test:sync']],
    ['test:contract', ['test:contract']],
    // 桌面壳（note-desktop）的 cargo clippy + 单测：此前只存在于 GitHub CI，本地质量门不再漏检
    ...(SKIP_DESKTOP ? [] : [['test:desktop', ['test:desktop']]]),
    ['build', ['build']],
  ].filter(([name]) => want(name));

  let batch;
  if (SERIAL) {
    batch = [];
    for (const [name, cmdArgs] of parallel) {
      const r = await runStep(name, cmdArgs);
      batch.push(r);
      results.push(r);
      if (!r.ok) break;
    }
  } else {
    batch = await Promise.all(parallel.map(([name, cmdArgs]) => runStep(name, cmdArgs)));
    results.push(...batch);
  }

  if (batch.some((r) => !r.ok)) {
    printFailures(results);
    printTable(results);
    process.exit(1);
  }

  // 覆盖率与 check 里同一批 vitest 并发会互相争用产物/缓存，放在并行批次之后串行跑（docs-facts 已在上面的并行批次里）
  // verify:budget 依赖 build 产物：build 被裁剪时不跑
  const post = ['test:coverage', 'verify:budget'].filter(
    (step) => want(step) && (step !== 'verify:budget' || want('build')),
  );
  for (const step of post) {
    const r = await runStep(step, [step]);
    results.push(r);
    if (!r.ok) {
      printFailures(results);
      printTable(results);
      process.exit(1);
    }
  }

  printTable(results);
  if (scopePlan && !scopePlan.forceFull) {
    const skipped = Object.keys(scopePlan.skipped);
    if (skipped.length > 0) process.stdout.write(`\n裁剪记录：跳过 ${skipped.join('、')}（--scope auto）\n`);
  }
  process.stdout.write(`\nVERIFY_OK（共 ${((Date.now() - started) / 1000).toFixed(1)}s）\n`);
}

main();
