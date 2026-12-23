#!/usr/bin/env node
/** 启用仓库自带的 git 钩子（core.hooksPath=scripts/git-hooks）；只改本仓库 .git/config，不动全局配置。 */
import { chmodSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const hookDir = 'scripts/git-hooks';
const hookFile = join(root, hookDir, 'commit-msg');
chmodSync(hookFile, 0o755);
const res = spawnSync('git', ['config', 'core.hooksPath', hookDir], { cwd: root, encoding: 'utf8' });
if (res.status !== 0) {
  console.error(`hooks:install 失败：${res.stderr || res.stdout}`);
  process.exit(1);
}
const current = spawnSync('git', ['config', '--get', 'core.hooksPath'], { cwd: root, encoding: 'utf8' }).stdout.trim();
console.log(`HOOKS_OK：core.hooksPath=${current}（commit-msg 已启用；跳过用 git commit --no-verify）`);
