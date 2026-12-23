#!/usr/bin/env node
/**
 * 全量质量门（pnpm verify:full）：pnpm verify（含覆盖率）+ Playwright E2E（含 axe / 视觉快照）。
 * 快的门（verify ≤ 60s）用于每次提交前；全量门用于合入 main / 发版前 / 每日 CI。
 * 性能基准单独跑：pnpm test:bench（约 2–4 分钟，依赖机器性能）；verify:full --bench 可一并跑。
 * 本机若受沙箱批量删除限制（test-results 清理报 safe-delete），用 `pnpm test:e2e --trace=off` 或分 spec 跑；CI 不受影响。
 */
import { spawnSync } from 'node:child_process';

const withBench = process.argv.includes('--bench');
const STEPS = [['verify', ['verify']], ['test:e2e', ['test:e2e']], ...(withBench ? [['test:bench', ['test:bench']]] : [])];

const results = [];
const started = Date.now();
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
process.stdout.write('\n步骤耗时：\n');
for (const r of results) process.stdout.write(`  ${r.ok ? '✓' : '✗'} ${r.name}  ${(r.ms / 1000).toFixed(1)}s\n`);
const failed = results.some((r) => !r.ok);
if (failed || results.length !== STEPS.length) process.exit(1);
process.stdout.write(`\nVERIFY_FULL_OK（共 ${((Date.now() - started) / 1000).toFixed(1)}s）\n`);
