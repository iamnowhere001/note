#!/usr/bin/env node
/** 本地可重复测量四类请求的 D1 语句数/批次数（用 node:sqlite 模拟 D1，不代表真实 Cloudflare CPU）。 */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const res = spawnSync(
  'pnpm',
  ['--filter', '@note/worker', 'exec', 'vitest', 'run', 'src/limits.test.ts', '--reporter=verbose'],
  { cwd: root, stdio: 'inherit' },
);
if (res.status !== 0) process.exit(res.status ?? 1);
console.log('\n口径：statements = 一次 prepare 调用对应的一条 D1 语句；batches = env.DB.batch() 调用次数（batchStatements 为其中语句数）。');
console.log('真实免费账号的 CPU P50/P95 仍需在 staging 用 wrangler tail 观察，填入 docs/reports/M0.md 第 3 节。');
