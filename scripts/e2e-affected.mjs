#!/usr/bin/env node
/**
 * 受影响的 E2E 选择（pnpm test:e2e:affected [--list] [--base <ref>]）：按 git diff 映射 spec + 冒烟，只跑相关子集。
 * 全量 `pnpm test:e2e` 仍是发版前与每日兜底；未映射源码会打印提示，共享层改动提示补跑全量。
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectAffectedSpecs } from './e2e-affected-lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const listOnly = args.includes('--list');
const baseIdx = args.indexOf('--base');
const base = baseIdx >= 0 ? args[baseIdx + 1] : 'HEAD';
const git = (a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' });
const changedPaths = git(['diff', '--name-only', base])
  .split('\n')
  .map((s) => s.trim())
  .filter(Boolean);
const allSpecs = readdirSync(join(root, 'e2e'))
  .filter((f) => f.endsWith('.spec.ts'))
  .sort();
const result = selectAffectedSpecs({ changedPaths, allSpecs });

console.log(
  `E2E 受影响：${result.specs.length}/${allSpecs.length} 个 spec（改动 ${changedPaths.length} 文件，base ${base}）`,
);
for (const s of result.specs) console.log(`  - ${s}（${result.reasons[s].join('；')}）`);
if (result.unmapped.length > 0) console.log(`未映射源码（建议补跑全量）：${result.unmapped.join('、')}`);
if (result.broad) console.log('共享层改动：建议补跑全量 pnpm test:e2e');
if (listOnly) process.exit(0);
const res = spawnSync('pnpm', ['exec', 'playwright', 'test', '--config', 'e2e/playwright.config.ts', ...result.specs], {
  cwd: root,
  stdio: 'inherit',
});
process.exit(res.status ?? 1);
