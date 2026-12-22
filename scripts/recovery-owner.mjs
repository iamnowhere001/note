#!/usr/bin/env node
/**
 * 忘记密码 / 需要重设账号（ADR-0024/0025）：
 * 清空 account 里的密码哈希并撤销全部会话、配对链接与通行密钥，之后 /setup 可重新设置邮箱与密码。
 *   pnpm recovery:owner [--config wrangler.selfhost.toml] [--db note-db] [--local] [--dry-run]
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnvFile, parseSelfhostConfig } from './selfhost-lib.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WORKER_DIR = join(ROOT, 'apps/worker');
const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const local = argv.includes('--local');
const flag = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const config = flag('--config') ?? (existsSync(join(WORKER_DIR, 'wrangler.selfhost.toml')) ? 'wrangler.selfhost.toml' : 'wrangler.toml');
const configPath = resolve(WORKER_DIR, config);
const db =
  flag('--db') ??
  (existsSync(configPath) ? parseSelfhostConfig(readFileSync(configPath, 'utf8')).databaseName : undefined) ??
  'note-db';
const WRANGLER =
  [join(WORKER_DIR, 'node_modules/.bin/wrangler'), join(ROOT, 'node_modules/.bin/wrangler')].find((p) => existsSync(p)) ?? 'wrangler';

const now = Date.now();
const sql = [
  "UPDATE account SET auth_key_hash = '', auth_salt = '', auth_kdf = '' WHERE id = 1;",
  `UPDATE sessions SET revoked_at = ${now} WHERE revoked_at IS NULL;`,
  'DELETE FROM pair_tokens;',
  'DELETE FROM passkeys;',
  'DELETE FROM webauthn_challenges;',
].join(' ');

const args = ['d1', 'execute', db, local ? '--local' : '--remote', '--config', config, '--command', sql];
const pretty = [WRANGLER, ...args].map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(' ');
if (dryRun) {
  console.log(`[dry-run] $ ${pretty}`);
  process.exit(0);
}

console.log(`清空 ${db} 的账号密码凭据并撤销全部会话、配对链接与通行密钥…`);
const res = spawnSync(WRANGLER, args, { cwd: WORKER_DIR, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
if (res.status !== 0) {
  console.error(`✗ 重置失败：${(res.stderr || res.stdout || '').trim().slice(0, 500) || 'wrangler 退出码 ' + res.status}`);
  process.exit(1);
}

const envPath = join(ROOT, '.env.selfhost');
const env = existsSync(envPath) ? parseEnvFile(readFileSync(envPath, 'utf8')) : {};
const base = env.WORKER_URL ? env.WORKER_URL.replace(/\/+$/, '') : '<你的 Worker 地址>';
console.log('✓ 已清空账号密码凭据并撤销全部会话。');
console.log(`下一步：打开 ${base}/setup 重新设置邮箱与密码${env.SETUP_TOKEN ? '（填写 .env.selfhost 里的 SETUP_TOKEN）' : '（未设置 SETUP_TOKEN 时无需口令）'}。`);
