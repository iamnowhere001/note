#!/usr/bin/env node
/**
 * 全量质量门（pnpm verify:full）：pnpm verify（含覆盖率）+ Playwright E2E（含 axe / 视觉快照）。
 * 快的门（verify ≤ 60s）用于每次提交前；全量门用于合入 main / 发版前 / 每日 CI。
 * 性能基准单独跑：pnpm test:bench（约 2–4 分钟，依赖机器性能）；verify:full --bench 可一并跑。
 * 结束无论成败都写 .metrics/gate.json（head / ok / 失败步骤 / 失败用例 / bench / 时间），供 close-card 做证据门软校验
 * （治理方案 G1；.metrics/ 本地不入库）。本机若受沙箱批量删除限制（test-results 清理报 safe-delete），
 * 用 `pnpm test:e2e --trace=off` 或分 spec 跑；CI 不受影响。
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const withBench = process.argv.includes('--bench');
const STEPS = [['verify', ['verify']], ['test:e2e', ['test:e2e']], ...(withBench ? [['test:bench', ['test:bench']]] : [])];

function gitHead() {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

/** E2E 失败时收集失败用例：test-results/ 下每个失败用例一个目录（目录名含 spec 与用例名；其它步骤失败只记 failedSteps） */
function readFailedCases(results) {
  const e2e = results.find((r) => r.name === 'test:e2e');
  if (!e2e || e2e.ok) return [];
  const dir = join(root, 'test-results');
  if (!existsSync(dir)) return [];
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name);
  } catch {
    return [];
  }
}

const results = [];
const started = Date.now();
const startedAt = new Date(started).toISOString();
for (const [name, args] of STEPS) {
  const t0 = Date.now();
  process.stdout.write(`\n=== ${name} ===\n`);
  const r = spawnSync('pnpm', args, { stdio: 'inherit', env: process.env });
  const ms = Date.now() - t0;
  results.push({ name, ok: r.status === 0, ms });
  if (r.status !== 0) {
    process.stderr.write(`\nVERIFY_FULL_FAILED：${name} 失败（${(ms / 1000).toFixed(1)}s）\n`);
    break;
  }
}
const failedSteps = results.filter((r) => !r.ok).map((r) => r.name);
const ok = failedSteps.length === 0 && results.length === STEPS.length;
const gate = {
  version: 1,
  head: gitHead(),
  ok,
  bench: withBench,
  failedSteps,
  failedCases: ok ? [] : readFailedCases(results),
  startedAt,
  finishedAt: new Date().toISOString(),
  steps: results,
};
try {
  const outPath = join(root, '.metrics', 'gate.json');
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(gate, null, 2)}\n`);
  process.stdout.write(`\n证据门记录：.metrics/gate.json（head ${gate.head.slice(0, 7) || '—'}，${ok ? 'ok' : '未通过'}）\n`);
} catch (err) {
  process.stderr.write(`\n证据门记录写入失败（不改变退出码）：${err instanceof Error ? err.message : String(err)}\n`);
}

process.stdout.write('\n步骤耗时：\n');
for (const r of results) process.stdout.write(`  ${r.ok ? '✓' : '✗'} ${r.name}  ${(r.ms / 1000).toFixed(1)}s\n`);
if (!ok) process.exit(1);
process.stdout.write(`\nVERIFY_FULL_OK（共 ${((Date.now() - started) / 1000).toFixed(1)}s）\n`);