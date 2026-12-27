#!/usr/bin/env node
/**
 * 并行质量门（pnpm verify）：等价于原串行链，但把互不依赖的步骤并发执行以缩短反馈时间。
 *   1) verify:guards（秒级、快速失败，先串行跑完）
 *   2) 并行：test:selfhost / test:release / test:verify / check / test:sync / test:contract / test:desktop / build
 *   3) verify:budget（需要 build 产物，最后跑）
 * 输出静音：只在失败时打印该步骤末尾日志；结束时打印每步耗时表。
 * 排障可设 NOTE_VERIFY_SERIAL=1 退回逐个串行执行。
 * CI 的 verify job 可设 NOTE_VERIFY_SKIP_DESKTOP=1 跳过 test:desktop（桌面壳 clippy/test 由独立 rust job 覆盖，Linux 无需重复装 WebKit 依赖）。
 */
import { spawn } from 'node:child_process';

const SERIAL = process.env.NOTE_VERIFY_SERIAL === '1';
const SKIP_DESKTOP = process.env.NOTE_VERIFY_SKIP_DESKTOP === '1';
const FAIL_TAIL_LINES = 80;

function runStep(name, args) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn('pnpm', args, { stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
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

async function main() {
  const started = Date.now();
  const results = [];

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
  ];

  let batch;
  if (SERIAL) {
    batch = [];
    for (const [name, args] of parallel) {
      const r = await runStep(name, args);
      batch.push(r);
      results.push(r);
      if (!r.ok) break;
    }
  } else {
    batch = await Promise.all(parallel.map(([name, args]) => runStep(name, args)));
    results.push(...batch);
  }

  if (batch.some((r) => !r.ok)) {
    printFailures(results);
    printTable(results);
    process.exit(1);
  }

  // 覆盖率与 check 里同一批 vitest 并发会互相争用产物/缓存，放在并行批次之后串行跑（docs-facts 已在上面的并行批次里）
  for (const step of ['test:coverage', 'verify:budget']) {
    const r = await runStep(step, [step]);
    results.push(r);
    if (!r.ok) {
      printFailures(results);
      printTable(results);
      process.exit(1);
    }
  }

  printTable(results);
  process.stdout.write(`\nVERIFY_OK（共 ${((Date.now() - started) / 1000).toFixed(1)}s）\n`);
}

main();
