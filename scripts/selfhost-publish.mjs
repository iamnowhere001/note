#!/usr/bin/env node
/**
 * 把本地 deploy/ 发布到独立部署仓库 note-deploy（根目录即 deploy/ 内容）。
 * Cloudflare 控制台不接受 monorepo 子目录 URL，一键部署按钮要指向根目录仓库。
 * 用法：pnpm selfhost:publish [--dry-run]
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyProxyEnv, runRetry } from './release-net.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const proxyInfo = applyProxyEnv();
const DEPLOY = join(ROOT, 'deploy');
const REPO_SLUG = process.env.NOTE_DEPLOY_REPO ?? 'iamnowhere001/note-deploy';
const REMOTE = `https://github.com/${REPO_SLUG}.git`;
const dryRun = process.argv.includes('--dry-run');

const REQUIRED = ['worker.js', 'wrangler.toml', 'package.json', 'web/index.html'];

function fail(msg) {
  process.stderr.write(`\n✗ ${msg}\n`);
  process.exit(1);
}

function run(bin, args, cwd, opts = {}) {
  const res = opts.net
    ? runRetry(bin, args, {
        cwd,
        env: process.env,
        timeoutMs: 120000,
        attempts: 3,
        delayMs: 3000,
        onRetry: ({ attempt, nextDelayMs }) =>
          console.log(`  ⚠ ${bin} ${args[0] ?? ''} 网络抖动（第 ${attempt} 次失败），${Math.round(nextDelayMs / 1000)}s 后重试…`),
      })
    : spawnSync(bin, args, { cwd, stdio: 'pipe', encoding: 'utf8', timeout: 60000 });
  if (res.status !== 0) {
    const raw = `${res.stderr || res.stdout || res.error || ''}`;
    fail(`${bin} ${args[0] ?? ''} 失败：\n${raw.trim().slice(0, 600)}`);
  }
  return res.stdout ?? '';
}

for (const f of REQUIRED) {
  if (!existsSync(join(DEPLOY, f))) fail(`缺少 deploy/${f}，请先运行 pnpm selfhost:bundle 生成部署包`);
}

if (dryRun) {
  console.log(`[dry-run] 将把 deploy/ 推送到 ${REMOTE}（main）`);
  process.exit(0);
}
if (proxyInfo) console.log(`网络代理：${proxyInfo.source} → ${proxyInfo.url}`);

const tmp = mkdtempSync(join(tmpdir(), 'note-deploy-'));

try {
  cpSync(DEPLOY, tmp, { recursive: true });
  run('git', ['init', '-b', 'main'], tmp);
  run('git', ['add', '-A'], tmp);
  run(
    'git',
    ['-c', 'user.name=note', '-c', 'user.email=note@users.noreply.github.com', 'commit', '-m', `deploy: ${new Date().toISOString()}`],
    tmp,
  );
  run('git', ['push', '--force', REMOTE, 'main'], tmp, { net: true });
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(`已发布：https://github.com/${REPO_SLUG}`);
console.log(`一键部署地址：https://deploy.workers.cloudflare.com/?url=https://github.com/${REPO_SLUG}`);
