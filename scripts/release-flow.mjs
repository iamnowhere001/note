#!/usr/bin/env node
/**
 * 一键发版编排器（pnpm release <patch|minor|major|x.y.z> [选项]）。
 * 阶段：preflight → bump → verify → [e2e] → bundle → commit → desktop → publish → deploy
 *   bump    五处版本号同步（package.json / desktop package.json / tauri.conf.json / Cargo.toml+Cargo.lock / worker APP_VERSION）
 *           + CHANGELOG Unreleased 归档 + README「下载安装」段更新
 *   verify  并行质量门（scripts/verify-parallel.mjs）
 *   bundle  复用 dist 重新生成 deploy/（--reuse-dist）
 *   commit  release commit + 附注 tag v<version>
 *   desktop tauri build → SHA256SUMS.txt / latest.json / Note.app.tar.gz(.sig)
 *   publish git push + GitHub Release（gh，幂等）+ 上传全部产物
 *   deploy  推送 deploy/ 到 note-deploy；本机已配置自部署时顺带 selfhost:upgrade --reuse-dist
 * 选项：
 *   --dry-run            只打印计划与将改动的内容，不写盘、不构建、不推送
 *   --from <step>        从某阶段续跑（失败修复后不必重跑前面）
 *   --skip <a,b>         跳过阶段（如 --skip publish,deploy 只做本地发布）
 *   --e2e                包含 Playwright e2e 阶段（默认不含，与 pnpm verify 口径一致）
 *   --reuse-bundle       桌面阶段加 --skip-build，复用已有 target/release/bundle 产物
 *   --notes-file <md>    GitHub Release 说明（默认从 CHANGELOG 该版本段提取）
 *   --branch <name>      要求当前分支（默认 main）
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  VERSION_TARGETS,
  archiveChangelog,
  bumpCargoLock,
  bumpCargoToml,
  bumpJsonVersion,
  bumpWorkerTypes,
  extractVersionNotes,
  nextVersion,
  parseVersion,
  updateReadmeDownload,
} from './release-lib.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const withE2e = argv.includes('--e2e');
const reuseBundle = argv.includes('--reuse-bundle');
const optionValue = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : null;
};
const skipList = (optionValue('--skip') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const from = optionValue('--from');
const branch = optionValue('--branch') ?? 'main';
const notesFileArg = optionValue('--notes-file');
const specArg = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--from' && argv[i - 1] !== '--skip' && argv[i - 1] !== '--branch' && argv[i - 1] !== '--notes-file');

const STEPS = ['preflight', 'bump', 'verify', ...(withE2e ? ['e2e'] : []), 'bundle', 'commit', 'desktop', 'publish', 'deploy'];
for (const s of skipList) if (!STEPS.includes(s)) fail(`未知阶段：${s}（可用：${STEPS.join(' / ')}）`);
if (from && !STEPS.includes(from)) fail(`未知 --from 阶段：${from}（可用：${STEPS.join(' / ')}）`);
const fromIdx = from ? STEPS.indexOf(from) : 0;
const active = STEPS.filter((s, i) => i >= fromIdx && !skipList.includes(s));
const activeSet = new Set(active);
const timings = [];
const warnings = [];

function fail(msg) {
  process.stderr.write(`\n✗ ${msg}\n`);
  process.exit(1);
}

function log(msg) {
  process.stdout.write(`${msg}\n`);
}

function run(bin, args, opts = {}) {
  const res = spawnSync(bin, args, {
    cwd: opts.cwd ?? ROOT,
    stdio: opts.inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
    env: opts.env ?? process.env,
  });
  if (res.error) return { status: 1, stdout: '', stderr: String(res.error.message ?? res.error) };
  return { status: res.status ?? 1, stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
}

function git(args) {
  return run('git', args);
}

function readJson(rel) {
  return JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
}

const pkgVersion = readJson('package.json').version;
const bumpActive = activeSet.has('bump');
let version;
if (bumpActive) {
  if (!specArg) fail('用法：pnpm release <patch|minor|major|x.y.z> [--dry-run] [--from <step>] [--skip <a,b>]');
  try {
    version = nextVersion(pkgVersion, specArg);
  } catch (err) {
    fail(err.message);
  }
} else {
  version = pkgVersion;
  if (specArg && parseVersion(specArg) && specArg !== pkgVersion) {
    fail(`bump 阶段未启用，但目标版本 ${specArg} 与 package.json 当前版本 ${pkgVersion} 不一致`);
  }
}
const tag = `v${version}`;
log(`note 发版 v${pkgVersion} → v${version}${dryRun ? '（dry-run：只打印计划，不写盘、不构建、不推送）' : ''}`);
log(`阶段：${active.join(' → ')}`);

function step(name, fn) {
  const started = Date.now();
  log(`\n[${name}]`);
  fn();
  const ms = Date.now() - started;
  timings.push({ name, ms });
  log(`[${name}] 完成（${(ms / 1000).toFixed(1)}s）`);
}

// ── 版本号与文案的内存预演（dry-run 与 bump 共用，保证预览与真实写入一致） ──
function computeBump() {
  const next = {};
  const set = (rel, content) => {
    next[rel] = content;
  };
  const files = {
    'package.json': bumpJsonVersion(readFileSync(join(ROOT, 'package.json'), 'utf8'), version),
    'apps/desktop/package.json': bumpJsonVersion(readFileSync(join(ROOT, 'apps/desktop/package.json'), 'utf8'), version),
    'apps/desktop/src-tauri/tauri.conf.json': bumpJsonVersion(
      readFileSync(join(ROOT, 'apps/desktop/src-tauri/tauri.conf.json'), 'utf8'),
      version,
    ),
    'apps/desktop/src-tauri/Cargo.toml': bumpCargoToml(readFileSync(join(ROOT, 'apps/desktop/src-tauri/Cargo.toml'), 'utf8'), version),
    'apps/worker/src/types.ts': bumpWorkerTypes(readFileSync(join(ROOT, 'apps/worker/src/types.ts'), 'utf8'), version),
  };
  const lockPath = 'apps/desktop/src-tauri/Cargo.lock';
  if (existsSync(join(ROOT, lockPath))) {
    const before = readFileSync(join(ROOT, lockPath), 'utf8');
    const after = bumpCargoLock(before, 'note-desktop', version);
    if (after !== before) set(lockPath, after);
  }
  for (const [rel, content] of Object.entries(files)) set(rel, content);

  const today = new Date().toISOString().slice(0, 10);
  const changelogPath = join(ROOT, 'CHANGELOG.md');
  const changelogSrc = readFileSync(changelogPath, 'utf8');
  let archived;
  try {
    archived = archiveChangelog(changelogSrc, version, today);
  } catch (err) {
    fail(`${err.message}\n请先把待发布内容写进 CHANGELOG.md 的 Unreleased（pnpm close-card 会自动追加）。`);
  }
  set('CHANGELOG.md', archived.content);

  const readmePath = join(ROOT, 'README.md');
  const readmeSrc = readFileSync(readmePath, 'utf8');
  let readmeNext;
  try {
    readmeNext = updateReadmeDownload(readmeSrc, version);
  } catch (err) {
    fail(err.message);
  }
  set('README.md', readmeNext);
  return { files: next, entries: archived.entries, notes: archived.notes };
}

const planned = bumpActive ? computeBump() : null;

// ── preflight ──
function preflight() {
  const dirty = git(['status', '--porcelain']).stdout.trim();
  if (bumpActive && dirty) {
    const detail = dirty.split('\n').slice(0, 10).join('\n');
    if (dryRun) warnings.push(`工作区有未提交改动（正式发版要求干净）：\n${detail}`);
    else fail(`工作区不干净，请先提交或清理后再发版：\n${detail}`);
  }
  const currentBranch = git(['rev-parse', '--abbrev-ref', 'HEAD']).stdout.trim();
  if (currentBranch !== branch) {
    if (dryRun) warnings.push(`当前分支是 ${currentBranch}，正式发版要求在 ${branch}（或传 --branch <name>）`);
    else fail(`当前分支是 ${currentBranch}，发版要求在 ${branch}（或传 --branch <name>）。`);
  }
  if (git(['rev-parse', '-q', '--verify', `refs/tags/${tag}`]).status === 0) {
    if (dryRun) warnings.push(`tag ${tag} 已存在，正式发版会拒绝`);
    else fail(`tag ${tag} 已存在；如需重发请换版本号或先删除本地/远端 tag。`);
  }
  if (activeSet.has('desktop')) {
    const keyPath = join(homedir(), '.tauri', 'note.key');
    if (!process.env.TAURI_SIGNING_PRIVATE_KEY && !existsSync(keyPath)) {
      fail(`找不到 updater 签名私钥：${keyPath}\n生成命令见 docs/release.md；或 --skip desktop 只发 Web。`);
    }
  }
  if (activeSet.has('publish')) {
    const gh = run('gh', ['auth', 'status']);
    if (gh.status !== 0) {
      if (dryRun) warnings.push('gh 未登录：正式发版前需 gh auth login（或设置 GH_TOKEN）');
      else fail('未登录 GitHub CLI：请先运行 gh auth login（或设置 GH_TOKEN），或用 --skip publish 跳过 GitHub Release。');
    }
  }
  if (activeSet.has('bundle') && !existsSync(join(ROOT, 'apps/worker/package.json'))) {
    fail('仓库结构异常：找不到 apps/worker/package.json');
  }
  log(`  版本 v${pkgVersion} → v${version}；tag ${tag}；分支 ${branch}`);
  if (planned) {
    log(`  将同步版本号：${VERSION_TARGETS.join('、')}（+ Cargo.lock）`);
    log(`  CHANGELOG：Unreleased 归档为 [${version}]（${planned.entries} 条）并保留空 Unreleased`);
    log('  README：更新「下载安装」段的版本号、Release 链接与 dmg 文件名');
  }
  for (const w of warnings) log(`  ⚠ ${w}`);
}

// ── bump ──
function bump() {
  let changed = 0;
  for (const [rel, content] of Object.entries(planned.files)) {
    const full = join(ROOT, rel);
    if (readFileSync(full, 'utf8') === content) continue;
    writeFileSync(full, content);
    changed += 1;
    log(`  ✎ ${rel}`);
  }
  log(`  已写入 ${changed} 个文件（CHANGELOG 归档 ${planned.entries} 条，README 下载段已更新）`);
}

// ── verify / e2e ──
function verify() {
  const r = run('node', ['scripts/verify-parallel.mjs'], { inherit: true });
  if (r.status !== 0) fail('verify 未通过；修复后运行 `pnpm release --from verify` 续跑（无需重跑 bump）。');
}

function e2e() {
  const r = run('pnpm', ['test:e2e'], { inherit: true });
  if (r.status !== 0) fail('e2e 未通过；修复后运行 `pnpm release --from e2e` 续跑，或 --skip e2e 跳过。');
}

// ── bundle ──
function bundle() {
  const distVersionFile = join(ROOT, 'apps/web/dist/version.json');
  const distVersion = existsSync(distVersionFile) ? JSON.parse(readFileSync(distVersionFile, 'utf8')).version : null;
  if (distVersion !== version) {
    log(`  dist 版本 ${distVersion ?? '缺失'} 与目标 v${version} 不一致，先构建 Web…`);
    const b = run('pnpm', ['--filter', '@note/web', 'build'], { inherit: true });
    if (b.status !== 0) fail('Web 构建失败；修复后运行 `pnpm release --from bundle` 续跑。');
  }
  const r = run('node', ['scripts/selfhost-bundle.mjs', '--reuse-dist'], { inherit: true });
  if (r.status !== 0) fail('deploy/ 生成失败；修复后运行 `pnpm release --from bundle` 续跑。');
}

// ── commit + tag ──
function commit() {
  const message = `chore(release): ${tag}`;
  const headSubject = git(['log', '-1', '--format=%s']).stdout.trim();
  const releasePaths = [
    ...VERSION_TARGETS,
    'apps/desktop/src-tauri/Cargo.lock',
    'CHANGELOG.md',
    'README.md',
    ...(existsSync(join(ROOT, 'deploy')) ? ['deploy'] : []),
  ];
  if (headSubject === message) {
    log(`  已有 release commit（${message}），跳过提交`);
  } else {
    const add = git(['add', '--', ...releasePaths]);
    if (add.status !== 0) fail(`git add 失败：${(add.stderr || add.stdout).trim().slice(0, 300)}`);
    const staged = git(['diff', '--cached', '--name-only']).stdout.trim();
    if (!staged) fail('没有可提交的发布改动（版本号/CHANGELOG/README/deploy 均无变化）。');
    const c = git(['commit', '-m', message]);
    if (c.status !== 0) fail(`git commit 失败：${(c.stderr || c.stdout).trim().slice(0, 400)}`);
    log(`  ${message}（${staged.split('\n').length} 个文件）`);
  }
  if (git(['rev-parse', '-q', '--verify', `refs/tags/${tag}`]).status === 0) {
    log(`  tag ${tag} 已存在，跳过`);
  } else {
    const t = git(['tag', '-a', tag, '-m', tag]);
    if (t.status !== 0) fail(`git tag 失败：${(t.stderr || t.stdout).trim().slice(0, 300)}`);
    log(`  已创建附注 tag ${tag}`);
  }
}

// ── desktop ──
function desktop() {
  const args = ['scripts/release.mjs'];
  if (reuseBundle) args.push('--skip-build');
  const r = run('node', args, { inherit: true });
  if (r.status !== 0) fail('桌面端发布产物生成失败；修复后运行 `pnpm release --from desktop` 续跑。');
}

// ── publish（git push + GitHub Release） ──
function publish() {
  const pushBranch = git(['push', 'origin', `HEAD:${branch}`]);
  if (pushBranch.status !== 0) {
    fail(`git push 失败：${(pushBranch.stderr || pushBranch.stdout).trim().slice(0, 400)}\n其余产物已生成，可修复凭据后运行 \`pnpm release --from publish\` 续跑。`);
  }
  const pushTag = git(['push', 'origin', `refs/tags/${tag}`]);
  if (pushTag.status !== 0) fail(`git push tag 失败：${(pushTag.stderr || pushTag.stdout).trim().slice(0, 400)}`);

  const notesDir = join(ROOT, 'target/release/bundle');
  mkdirSync(notesDir, { recursive: true });
  let notesPath = notesFileArg;
  if (!notesPath) {
    const notes = extractVersionNotes(readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8'), version) ?? `Note v${version}`;
    notesPath = join(notesDir, 'RELEASE_NOTES.md');
    writeFileSync(notesPath, `${notes}\n`);
  }
  const args = ['scripts/release.mjs', '--skip-build', '--publish', '--notes-file', notesPath];
  const r = run('node', args, { inherit: true });
  if (r.status !== 0) fail('GitHub Release 发布失败；修复后运行 `pnpm release --from publish` 续跑（幂等）。');
}

// ── deploy（note-deploy 仓库 + 已配置的自部署实例） ──
function deploy() {
  const pub = run('node', ['scripts/selfhost-publish.mjs'], { inherit: true });
  if (pub.status !== 0) fail('推送 note-deploy 失败；其余已发布，可单独重跑 `pnpm selfhost:publish`。');
  const hasSelfhost =
    existsSync(join(ROOT, 'apps/worker/wrangler.selfhost.toml')) && existsSync(join(ROOT, '.env.selfhost'));
  if (hasSelfhost) {
    const up = run('node', ['scripts/selfhost.mjs', 'upgrade', '--reuse-dist'], { inherit: true });
    if (up.status !== 0) fail('自部署实例升级失败；可单独重跑 `pnpm selfhost:upgrade --reuse-dist`。');
  } else {
    log('  本机未配置自部署实例（缺 apps/worker/wrangler.selfhost.toml 或 .env.selfhost），跳过 selfhost:upgrade；需要时运行 `pnpm selfhost:upgrade`。');
  }
}

if (dryRun) {
  preflight();
  log('\n将执行：');
  for (const s of active) log(`  - ${s}`);
  if (planned) {
    log(`\n将写入的文件：${Object.keys(planned.files).join('、')}`);
    log(`  CHANGELOG 归档条目数：${planned.entries}`);
    log(`  commit：chore(release): ${tag}；tag：${tag}（附注）`);
  }
  if (activeSet.has('desktop')) {
    log(`  桌面产物：Note_${version}_<arch>.dmg、Note.app.tar.gz(.sig)、SHA256SUMS.txt、latest.json`);
  }
  if (activeSet.has('publish')) log(`  GitHub Release：${tag}（Latest 正式版，上传 dmg/SHA256SUMS.txt/Note.app.tar.gz(.sig)/latest.json）`);
  if (activeSet.has('deploy')) log('  deploy/：推送 note-deploy；本机已配置自部署时顺带 selfhost:upgrade --reuse-dist');
  log('\ndry-run 未写入任何文件。正式执行：pnpm release <版本>（去掉 --dry-run）');
  process.exit(0);
}

const runners = { preflight, bump, verify, e2e, bundle, commit, desktop, publish, deploy };
for (const name of active) step(name, runners[name]);

log('\n发版流程完成 ✅');
for (const t of timings) log(`  ${t.name.padEnd(10)} ${(t.ms / 1000).toFixed(1)}s`);
log(`  版本：v${version}；tag：${tag}`);
if (activeSet.has('publish')) {
  log(`  GitHub Release：https://github.com/iamnowhere001/note/releases/tag/${tag}`);
} else {
  log('  尚未推送到 GitHub Release；补跑：pnpm release --from publish');
}
const dirtyAfter = git(['status', '--porcelain']).stdout.trim();
if (dirtyAfter) log(`  ⚠ 工作区仍有未提交改动：\n${dirtyAfter.split('\n').slice(0, 8).join('\n')}`);
