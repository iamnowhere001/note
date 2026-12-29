#!/usr/bin/env node
/**
 * 只格式化本次改动文件（`pnpm format:changed`）：对比 HEAD 的改动 + 未跟踪文件，交给 Prettier --write。
 * 不整仓格式化；存量未格式化文件在触碰时由本人决定是否一起格式化。
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formattableFiles } from './git-hooks-lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
let changed = [];
try {
  changed = git(['diff', '--name-only', 'HEAD']).split('\n');
} catch {
  changed = [];
}
changed.push(...git(['ls-files', '--others', '--exclude-standard']).split('\n'));
const existing = [...new Set(changed.map((s) => s.trim()).filter(Boolean))].filter((p) => existsSync(resolve(root, p)));
const targets = formattableFiles(existing.map((path) => ({ path, status: 'M' })));
if (targets.length === 0) {
  console.log('format:changed：没有可格式化的改动文件');
  process.exit(0);
}
const bin = resolve(root, 'node_modules/prettier/bin/prettier.cjs');
if (!existsSync(bin)) {
  console.error('format:changed：未找到 Prettier（先 pnpm install）');
  process.exit(1);
}
const res = spawnSync(process.execPath, [bin, '--write', '--ignore-unknown', ...targets], {
  cwd: root,
  stdio: 'inherit',
});
process.exit(res.status ?? 1);
