#!/usr/bin/env node
/**
 * 桌面端发布脚本：校验版本号一致 → `tauri build`（release，产物在仓库根 target/release/bundle/）→ 检查签名状态 → 生成 SHA256SUMS.txt。
 * 用法：pnpm desktop:release [--dry-run] [--skip-build]
 * 签名/公证策略与 updater 接入清单见 docs/release.md。
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BUNDLE_DIR = join(ROOT, 'target/release/bundle');
const DMG_DIR = join(BUNDLE_DIR, 'dmg');
const APP_PATH = join(BUNDLE_DIR, 'macos/Note.app');
const dryRun = process.argv.includes('--dry-run');
const skipBuild = process.argv.includes('--skip-build');

function fail(msg) {
  process.stderr.write(`\n✗ ${msg}\n`);
  process.exit(1);
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function run(bin, args, opts = {}) {
  if (dryRun) {
    process.stdout.write(`[dry-run] $ ${bin} ${args.join(' ')}\n`);
    return { status: 0, stdout: '', stderr: '' };
  }
  const res = spawnSync(bin, args, { cwd: opts.cwd ?? ROOT, encoding: 'utf8', stdio: opts.inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'] });
  if (res.error) return { status: 1, stdout: '', stderr: String(res.error.message ?? res.error) };
  return { status: res.status ?? 1, stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
}

if (process.platform !== 'darwin') fail('当前发布脚本只支持 macOS（dmg / .app）。');

// 1) 版本号一致性：root package.json = desktop package.json = tauri.conf.json（Cargo.toml 由 tauri 构建时以 config 为准）
const versions = {
  'package.json': readJson(join(ROOT, 'package.json')).version,
  'apps/desktop/package.json': readJson(join(ROOT, 'apps/desktop/package.json')).version,
  'apps/desktop/src-tauri/tauri.conf.json': readJson(join(ROOT, 'apps/desktop/src-tauri/tauri.conf.json')).version,
};
const unique = [...new Set(Object.values(versions))];
if (unique.length !== 1) {
  fail(`版本号不一致，请先统一（规则见 docs/release.md）：\n${Object.entries(versions).map(([k, v]) => `  ${k}: ${v}`).join('\n')}`);
}
const version = unique[0];
const workerVersion = /APP_VERSION\s*=\s*'([^']+)'/.exec(readFileSync(join(ROOT, 'apps/worker/src/types.ts'), 'utf8'))?.[1];
if (workerVersion !== version) {
  fail(`apps/worker/src/types.ts 的 APP_VERSION=${workerVersion ?? '缺失'} 与 package.json=${version} 不一致，请同步后重试。`);
}
console.log(`note 桌面端发布 v${version}${dryRun ? '（dry-run）' : ''}`);

// 2) 构建
if (skipBuild) {
  console.log('② 跳过构建（--skip-build）');
} else {
  console.log('② 构建 release 安装包（tauri build）…');
  const build = run('pnpm', ['--filter', '@note/desktop', 'desktop:build'], { inherit: !dryRun });
  if (build.status !== 0) fail('tauri build 失败；修复后重试（未生成发布产物）。');
}

if (dryRun) {
  console.log(`[dry-run] 将检查 ${APP_PATH.replace(ROOT + '/', '')} 签名状态，计算 ${DMG_DIR.replace(ROOT + '/', '')}/*.dmg 的 SHA-256 并写入 SHA256SUMS.txt`);
  console.log('发布说明：docs/release.md');
  process.exit(0);
}

// 3) 找到 dmg 并检查
if (!existsSync(DMG_DIR)) fail(`找不到 dmg 目录：${DMG_DIR}\n请先运行 pnpm desktop:release（去掉 --skip-build）。`);
const dmgs = readdirSync(DMG_DIR).filter((f) => f.endsWith('.dmg')).sort();
if (!dmgs.length) fail(`没有找到 .dmg 产物：${DMG_DIR}`);
const expected = `Note_${version}_`;
const latest = dmgs.filter((f) => f.includes(expected));
if (!latest.length) fail(`没有找到版本 v${version} 的 dmg（现有：${dmgs.join(', ')}）；可能 tauri.conf.json 的 version 未生效，清理后重试。`);

// 4) 签名状态（只报告，不自作主张签名/公证）
let signState = '未检测到签名信息';
if (existsSync(APP_PATH)) {
  const dv = run('codesign', ['-dv', '--verbose=2', APP_PATH]);
  const info = `${dv.stderr}\n${dv.stdout}`;
  if (/Signature=adhoc/i.test(info)) signState = 'ad-hoc 签名（未公证，首次打开需放行，见 docs/release.md）';
  else if (/Authority=Developer ID Application/i.test(info)) signState = 'Developer ID 签名（仍需确认是否已公证）';
  else if (/Authority=/i.test(info)) signState = '已签名（请确认是否为 Developer ID 且已公证）';
} else {
  signState = '未找到 Note.app（只打包了 dmg）';
}

// 5) 校验和
const lines = [];
for (const file of latest) {
  const full = join(DMG_DIR, file);
  const hash = createHash('sha256');
  hash.update(readFileSync(full));
  const sizeMb = (statSync(full).size / 1024 / 1024).toFixed(1);
  lines.push(`${hash.digest('hex')}  ${file}`);
  console.log(`③ 产物：${full.replace(ROOT + '/', '')}（${sizeMb} MB）· ${signState}`);
}
const sumsPath = join(BUNDLE_DIR, 'SHA256SUMS.txt');
writeFileSync(sumsPath, `${lines.join('\n')}\n`);
console.log(`④ 校验和已写入：${sumsPath.replace(ROOT + '/', '')}`);
console.log('\n发布完成 ✅');
console.log('  校验：cd target/release/bundle/dmg && shasum -a 256 -c ../SHA256SUMS.txt');
console.log('  未公证时首次打开：xattr -dr com.apple.quarantine /Applications/Note.app');
console.log('  更多说明：docs/release.md');