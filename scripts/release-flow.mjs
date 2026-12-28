#!/usr/bin/env node
/**
 * 一键发版编排器（pnpm release <patch|minor|major|x.y.z> [选项]）。
 * 阶段：preflight → bump → verify → [e2e ‖ desktop] → bundle → commit → publish → windows → promote → deploy
 *   bump    五处版本号同步（package.json / desktop package.json / tauri.conf.json / Cargo.toml+Cargo.lock / worker APP_VERSION）
 *           + CHANGELOG Unreleased 归档 + README.md / README_EN.md「下载安装」段更新
 *   verify  并行质量门（scripts/verify-parallel.mjs）
 *   e2e     Playwright 全量 E2E（生产预览 + 多 worker）；与 desktop 互不依赖，同时启用时并发执行
 *   desktop tauri build → 按规范名暂存 note-<version>-macos-<arch>.{dmg,dmg.sha256,app.tar.gz,app.tar.gz.sha256,app.tar.gz.sig} + latest.json
 *   bundle  复用 dist 重新生成 deploy/（--reuse-dist）
 *   commit  release commit + 附注 tag v<version>
 *   publish git push + GitHub「草稿 Release」（--draft，不公开、不影响更新器；说明为「## 中文 + ## English」双语）+ 上传 macOS 6 个产物
 *   windows 触发 windows-desktop.yml（workflow_dispatch，tag=v<version>，upload_to_release=true）并等待完成（约 10 分钟）
 *   promote 核对 9 个产物（macOS 6 + Windows 3，latest.json 共用）与 latest.json 双平台条目 → 草稿转正为 Latest
 *   deploy  推送 deploy/ 到 note-deploy；本机已配置自部署时顺带 selfhost:upgrade --reuse-dist
 * 选项：
 *   --dry-run            只打印计划与将改动的内容，不写盘、不构建、不推送
 *   --from <step>        从某阶段续跑（失败修复后不必重跑前面，如 --from windows 只重等 Windows、--from promote 只转正）
 *   --skip <a,b>         跳过阶段（如 --skip publish,deploy 只做本地发布；skip publish 会连带跳过 windows、promote）
 *   --no-e2e             跳过 Playwright e2e 阶段（默认包含：发版前跑全量 E2E，含 axe / 视觉）
 *   --reuse-bundle       桌面阶段加 --skip-build，复用已有 target/release/bundle 产物
 *   --notes-file <md>    GitHub Release 说明整份覆盖（默认双语：中文取 CHANGELOG 该版本段，英文取 release-notes/v<version>.en.md）
 *   --branch <name>      要求当前分支（默认 main）
 *   --allow-red-ci       HEAD 的 CI 结论不是 success 时仍继续（默认拒绝）
 *   --windows-timeout <分>  windows 阶段等待 Windows 构建的最长分钟数（默认 20）
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REPO_SLUG,
  VERSION_TARGETS,
  archiveChangelog,
  bumpCargoLock,
  bumpCargoToml,
  bumpJsonVersion,
  bumpWorkerTypes,
  evaluateHeadCiResult,
  localDateStamp,
  nextVersion,
  parseVersion,
  planReleaseSteps,
  releaseAssetList,
  releaseNotesTranslationPath,
  updateReadmeDownload,
  updateReadmeDownloadEn,
} from './release-lib.mjs';
import { resolveReleaseNotes } from './release-notes.mjs';
import { ensureGhAuth, ghAuthHint } from './gh-auth.mjs';
import { applyProxyEnv, runRetry } from './release-net.mjs';
import { createReleaseRemote } from './release-remote.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// 系统代理（macOS scutil）或环境变量自动注入：git / gh / wrangler / curl 子进程都走代理，避免直连超时
const proxyInfo = applyProxyEnv();
const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const withE2e = !argv.includes('--no-e2e');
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
const allowRedCi = argv.includes('--allow-red-ci');
const windowsTimeoutMin = (() => {
  const raw = optionValue('--windows-timeout');
  if (!raw) return 20;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) fail(`--windows-timeout 需要正数分钟，收到：${raw}`);
  return n;
})();
const specArg = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--from' && argv[i - 1] !== '--skip' && argv[i - 1] !== '--branch' && argv[i - 1] !== '--notes-file');

let plan;
try {
  plan = planReleaseSteps({ withE2e, skip: skipList, from });
} catch (err) {
  fail(err.message);
}
const { active, groups } = plan;
const activeSet = new Set(active);
const timings = [];
let currentStep = null;
let timingsPrinted = false;
const warnings = [];
// publish / windows / promote 都需要 gh（建草稿、查 Release、触发并等待 Windows workflow、转正 Latest）：尽早解析凭据并注入 GH_TOKEN
const needsGh = ['publish', 'windows', 'promote'].some((s) => activeSet.has(s));
const ghAuth = needsGh ? ensureGhAuth() : null;

function fail(msg) {
  process.stderr.write(`\n✗ ${msg}\n`);
  process.exit(1);
}

function log(msg) {
  process.stdout.write(`${msg}\n`);
}

function printTimings() {
  if (timingsPrinted || !timings.length) return;
  timingsPrinted = true;
  log('\n阶段耗时：');
  for (const t of timings) log(`  ${t.ok === false ? '✗' : '✓'} ${t.name.padEnd(10)} ${(t.ms / 1000).toFixed(1)}s`);
}
// 失败退出也回显耗时：当前进行中的阶段记为其失败耗时，方便定位卡在哪一步
process.on('exit', (code) => {
  if (code !== 0 && currentStep) timings.push({ name: currentStep.name, ms: Date.now() - currentStep.started, ok: false });
  printTimings();
});

function run(bin, args, opts = {}) {
  const res = spawnSync(bin, args, {
    cwd: opts.cwd ?? ROOT,
    stdio: opts.inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
    env: opts.env ?? process.env,
    ...(opts.timeout ? { timeout: opts.timeout } : {}),
  });
  if (res.error) return { status: 1, stdout: '', stderr: String(res.error.message ?? res.error) };
  return { status: res.status ?? 1, stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
}

function git(args) {
  return run('git', args);
}

function gitRetry(args, label) {
  const onRetry = ({ attempt, nextDelayMs }) => log(`  ⚠ git ${label} 网络抖动（第 ${attempt} 次失败），${Math.round(nextDelayMs / 1000)}s 后重试…`);
  return runRetry('git', args, { cwd: ROOT, env: process.env, timeoutMs: 120000, attempts: 3, delayMs: 3000, onRetry });
}

/** 并发阶段：同时启动两个子进程，按标签前缀输出日志，返回 { name, status, ms } */
function spawnLabeled(label, bin, args) {
  return new Promise((resolve) => {
    const started = Date.now();
    let finished = false;
    const child = spawn(bin, args, { cwd: ROOT, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
    const pipe = (stream, target) => {
      let buf = '';
      stream.setEncoding('utf8');
      stream.on('data', (chunk) => {
        buf += chunk;
        const lines = buf.split('\n');
        buf = lines.pop() ?? '';
        for (const line of lines) target.write(`[${label}] ${line}\n`);
      });
      stream.on('end', () => {
        if (buf) target.write(`[${label}] ${buf}\n`);
      });
    };
    pipe(child.stdout, process.stdout);
    pipe(child.stderr, process.stderr);
    const done = (status) => {
      if (finished) return;
      finished = true;
      resolve({ name: label, status, ms: Date.now() - started });
    };
    child.on('error', (err) => {
      process.stderr.write(`[${label}] ${String(err?.message ?? err)}\n`);
      done(1);
    });
    child.on('close', (code) => done(code ?? 1));
  });
}

async function runParallel(names) {
  const started = Date.now();
  log(`\n[${names.join(' + ')}]（并发）`);
  // 并发前先把 Web 产物对齐到当前源码（turbo 缓存命中约 0.1s），避免两个子进程同时冷构建同一份 dist
  const web = run('pnpm', ['-w', 'exec', 'turbo', 'run', 'build', '--filter=@note/web', '--output-logs=errors-only'], {
    inherit: true,
  });
  if (web.status !== 0) fail('Web 构建失败；修复后运行 `pnpm release --from e2e` 续跑。');
  const tasks = names.map((name) => {
    if (name === 'e2e') return spawnLabeled('e2e', 'pnpm', ['test:e2e']);
    return spawnLabeled('desktop', 'node', ['scripts/release.mjs', ...(reuseBundle ? ['--skip-build'] : [])]);
  });
  const results = await Promise.all(tasks);
  for (const r of results) timings.push({ name: r.name, ms: r.ms });
  log(
    `[${names.join(' + ')}] 完成（并发墙钟 ${((Date.now() - started) / 1000).toFixed(1)}s：` +
      `${results.map((r) => `${r.name} ${(r.ms / 1000).toFixed(1)}s`).join(' / ')}）`,
  );
  const failed = results.find((r) => r.status !== 0);
  if (!failed) return;
  if (failed.name === 'e2e') fail('e2e 未通过；修复后运行 `pnpm release --from e2e` 续跑，或 --skip e2e 跳过。');
  fail('桌面端发布产物生成失败；修复后运行 `pnpm release --from desktop` 续跑。');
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
if (proxyInfo) log(`网络代理：${proxyInfo.source} → ${proxyInfo.url}（子进程 git/gh/wrangler/curl 自动使用）`);
if (plan.impliedSkips?.length) log(`（--skip 连带跳过依赖它的阶段：${plan.impliedSkips.join('、')}）`);

function step(name, fn) {
  const started = Date.now();
  log(`\n[${name}]`);
  currentStep = { name, started };
  fn();
  currentStep = null;
  const ms = Date.now() - started;
  timings.push({ name, ms, ok: true });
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

  const today = localDateStamp();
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
  const readmeEnPath = join(ROOT, 'README_EN.md');
  if (existsSync(readmeEnPath)) {
    let readmeEnNext;
    try {
      readmeEnNext = updateReadmeDownloadEn(readFileSync(readmeEnPath, 'utf8'), version);
    } catch (err) {
      fail(err.message);
    }
    set('README_EN.md', readmeEnNext);
  }
  return { files: next, entries: archived.entries, notes: archived.notes };
}

const planned = bumpActive ? computeBump() : null;

// ── 共享：本机自部署配置与 wrangler ──
function hasSelfhostConfig() {
  return existsSync(join(ROOT, 'apps/worker/wrangler.selfhost.toml')) && existsSync(join(ROOT, '.env.selfhost'));
}

function wranglerBin() {
  return (
    [join(ROOT, 'apps/worker/node_modules/.bin/wrangler'), join(ROOT, 'node_modules/.bin/wrangler')].find((p) => existsSync(p)) ??
    'wrangler'
  );
}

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
  // 本地不得落后/分叉于 origin（否则 push 阶段才失败）；用 ls-remote 只读检查，不改 .git；网络卡住 15s 超时不阻塞发版
  let aheadOfRemote = 0;
  if (git(['remote', 'get-url', 'origin']).status === 0) {
    const ls = runRetry('git', ['ls-remote', 'origin', `refs/heads/${branch}`], { cwd: ROOT, env: process.env, timeoutMs: 15000, attempts: 2, delayMs: 1500 });
    const remoteSha = ls.status === 0 ? ls.stdout.trim().split(/\s+/)[0] : '';
    if (!remoteSha) {
      if (!dryRun) warnings.push(`无法读取 origin/${branch} 的远端状态（网络或凭据问题），push 阶段可能失败`);
    } else if (git(['merge-base', '--is-ancestor', remoteSha, 'HEAD']).status !== 0) {
      const msg = `本地 ${branch} 与 origin/${branch} 不同步（远端有新提交或已分叉），请先 git pull --rebase 再发版`;
      if (dryRun) warnings.push(msg);
      else fail(msg);
    } else {
      aheadOfRemote = Number(git(['rev-list', '--count', `${remoteSha}..HEAD`]).stdout.trim()) || 0;
      if (aheadOfRemote > 0) log(`  远端同步：将推送 ${aheadOfRemote} 个本地提交到 origin/${branch}`);
    }
  }
  if (activeSet.has('desktop')) {
    const keyPath = join(homedir(), '.tauri', 'note.key');
    if (!process.env.TAURI_SIGNING_PRIVATE_KEY && !existsSync(keyPath)) {
      fail(`找不到 updater 签名私钥：${keyPath}\n生成命令见 docs/release.md；或 --skip desktop 只发 Web。`);
    }
  }
  if (needsGh) {
    const auth = ghAuth ?? ensureGhAuth();
    if (!auth.ok) {
      if (dryRun) warnings.push('gh 未登录且钥匙串中无 GitHub 凭据：正式发版前需 gh auth login / 设置 GH_TOKEN');
      else fail(`${ghAuthHint()}\n或用 --skip publish 跳过 GitHub Release。`);
    } else if (auth.source === 'keychain') {
      log(`  gh 凭据：使用 macOS 钥匙串「${auth.service}」`);
    } else if (auth.source === 'gh') {
      log('  gh 凭据：使用 gh 已登录配置');
    }
    // CI 门禁：HEAD 的 CI 结论不是 success 就拒绝发布（--allow-red-ci 跳过）。
    // 本地领先 origin（HEAD 尚未推送）时没有 CI 记录，只提示不拦截 —— push 后 CI 会对发布提交运行。
    if (aheadOfRemote > 0) {
      log(`  CI：本地领先 origin ${aheadOfRemote} 个提交，HEAD 尚无 CI 记录（push 后 CI 将对发布提交运行）`);
    } else {
      const headSha = git(['rev-parse', 'HEAD']).stdout.trim();
      const list = run('gh', ['run', 'list', '--workflow', 'ci.yml', '--commit', headSha, '--limit', '1', '--json', 'status,conclusion,url'], {
        timeout: 15000,
      });
      let ciRun = null;
      if (list.status === 0) {
        try {
          ciRun = JSON.parse(list.stdout || '[]')[0] ?? null;
        } catch {
          ciRun = null;
        }
      }
      const verdict = evaluateHeadCiResult(ciRun);
      if (verdict.ok) log(`  CI：${verdict.reason}`);
      else if (!verdict.known) log(`  CI：${verdict.reason}`);
      else if (allowRedCi) warnings.push(`${verdict.reason}（已用 --allow-red-ci 继续）`);
      else if (dryRun) warnings.push(`${verdict.reason}；正式发版会拒绝（修复后重试，或加 --allow-red-ci 明确跳过）`);
      else fail(`${verdict.reason}\n先等 CI 修绿再发版，或加 --allow-red-ci 明确跳过。`);
    }
  }
  if (activeSet.has('deploy') && hasSelfhostConfig()) {
    const who = runRetry(wranglerBin(), ['whoami'], { cwd: ROOT, env: process.env, timeoutMs: 30000, attempts: 2, delayMs: 1500 });
    const text = `${who.stdout}\n${who.stderr}`;
    const loggedIn = who.status === 0 && !/not authenticated|not logged in|please run .*wrangler login/i.test(text);
    if (!loggedIn) {
      const msg = 'Cloudflare 未登录（deploy 阶段需要）：请先运行 `pnpm --filter @note/worker exec wrangler login`';
      if (dryRun) warnings.push(msg);
      else fail(`${msg}\n或 --skip deploy 跳过自部署升级。`);
    } else {
      log('  Cloudflare：wrangler 已登录（deploy 阶段将执行 selfhost:upgrade + doctor）');
    }
  }
  if (activeSet.has('bundle') && !existsSync(join(ROOT, 'apps/worker/package.json'))) {
    fail('仓库结构异常：找不到 apps/worker/package.json');
  }
  if (activeSet.has('publish') && !notesFileArg) {
    const draft = resolveReleaseNotes({ root: ROOT, version, zhSection: planned?.notes ?? null });
    if (draft.ok) {
      log(`  发布说明：中英双语（中文取自 CHANGELOG 的 v${version} 条目，英文 ${draft.file}，${draft.zhCount} 条）`);
    } else if (dryRun) warnings.push(`发布说明不完整：${draft.issues.join('；')}；正式发版会拒绝`);
    else fail(`发布说明不完整：${draft.issues.join('；')}\n格式见 docs/release.md「GitHub Release 中英双语说明」，或用 --notes-file <md> 提供整份说明。`);
  }
  log(`  版本 v${pkgVersion} → v${version}；tag ${tag}；分支 ${branch}`);
  if (planned) {
    log(`  将同步版本号：${VERSION_TARGETS.join('、')}（+ Cargo.lock）`);
    log(`  CHANGELOG：Unreleased 归档为 [${version}]（${planned.entries} 条）并保留空 Unreleased`);
    log('  README：更新「下载安装」段的版本号、Release 链接与规范资产文件名（README.md + README_EN.md）');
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
  log(`  已写入 ${changed} 个文件（CHANGELOG 归档 ${planned.entries} 条，README / README_EN.md 下载段已更新）`);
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
    ...(existsSync(join(ROOT, 'README_EN.md')) ? ['README_EN.md'] : []),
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

// ── 远端阶段（publish 草稿 / windows 等待 / promote 转正）──
const REPO = process.env.NOTE_RELEASE_REPO ?? REPO_SLUG;

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

const remote = createReleaseRemote({
  repo: REPO,
  tag,
  version,
  git,
  sleep: sleepSync,
  log,
  fail,
  timeoutMin: windowsTimeoutMin,
});

// ── publish（git push + 草稿 GitHub Release + 上传 macOS 产物） ──
function publish() {
  const pushBranch = gitRetry(['push', 'origin', `HEAD:${branch}`], 'push origin');
  if (pushBranch.status !== 0) {
    fail(
      `git push 失败：${(pushBranch.stderr || pushBranch.stdout || pushBranch.error || '').trim().slice(0, 400)}\n` +
        '其余产物已生成，可修复网络/凭据后运行 `pnpm release --from publish` 续跑。',
    );
  }
  const pushTag = gitRetry(['push', 'origin', `refs/tags/${tag}`], 'push tag');
  if (pushTag.status !== 0) fail(`git push tag 失败：${(pushTag.stderr || pushTag.stdout || pushTag.error || '').trim().slice(0, 400)}`);

  const notesDir = join(ROOT, 'target/release/bundle');
  mkdirSync(notesDir, { recursive: true });
  let notesPath = notesFileArg;
  if (!notesPath) {
    const draft = resolveReleaseNotes({ root: ROOT, version });
    if (!draft.ok) fail(`发布说明不完整，无法创建 GitHub Release：\n - ${draft.issues.join('\n - ')}`);
    notesPath = join(notesDir, 'RELEASE_NOTES.md');
    writeFileSync(notesPath, draft.content);
    log(`  发布说明：中英双语 ${draft.zhCount} 条（中文取自 CHANGELOG，英文 ${draft.file}）`);
  }
  const args = ['scripts/release.mjs', '--skip-build', '--publish', '--draft', '--notes-file', notesPath];
  const r = run('node', args, { inherit: true });
  if (r.status !== 0) fail('创建草稿 GitHub Release 失败；修复后运行 `pnpm release --from publish` 续跑（幂等）。');
  remote.verifyDraft();
}

// ── windows（触发并等待 Windows 构建，完成后确认双平台产物） ──
function windows() {
  remote.waitWindows();
}

// ── promote（核对双平台产物与 latest.json → 草稿转正为 Latest） ──
function promote() {
  remote.promote();
}

// ── deploy（note-deploy 仓库 + 已配置的自部署实例） ──
function deploy() {
  const pub = run('node', ['scripts/selfhost-publish.mjs'], { inherit: true });
  if (pub.status !== 0) fail('推送 note-deploy 失败；其余已发布，可单独重跑 `pnpm selfhost:publish`。');
  if (!hasSelfhostConfig()) {
    log('  本机未配置自部署实例（缺 apps/worker/wrangler.selfhost.toml 或 .env.selfhost），跳过 selfhost:upgrade；需要时运行 `pnpm selfhost:upgrade`。');
    return;
  }
  const up = run('node', ['scripts/selfhost.mjs', 'upgrade', '--reuse-dist'], { inherit: true });
  if (up.status !== 0) fail('自部署实例升级失败；可单独重跑 `pnpm selfhost:upgrade --reuse-dist`。');
  const doc = run('node', ['scripts/selfhost.mjs', 'doctor'], { inherit: true });
  if (doc.status !== 0) fail('自部署实例升级后自检未通过；修复后运行 `pnpm selfhost:doctor` 复核。');
  log('  自部署自检通过（selfhost:doctor）');
}

if (dryRun) {
  preflight();
  log('\n将执行：');
  for (const s of active) log(`  - ${s}`);
  if (plan.parallel.length > 1) log(`  并发：${plan.parallel.join(' + ')}（互不依赖，任一失败都会阻断后续阶段）`);
  if (planned) {
    log(`\n将写入的文件：${Object.keys(planned.files).join('、')}`);
    log(`  CHANGELOG 归档条目数：${planned.entries}`);
    log(`  commit：chore(release): ${tag}；tag：${tag}（附注）`);
  }
  if (activeSet.has('desktop') || activeSet.has('publish')) log(`  发布资产：${releaseAssetList(version, process.arch).join('、')}`);
  if (activeSet.has('publish')) log(`  GitHub Release：创建草稿 ${tag}（不公开、不设 Latest），说明为「## 中文 + ## English」双语（英文取 ${releaseNotesTranslationPath(version)}），上传 macOS 6 个产物`);
  if (activeSet.has('windows')) log(`  触发 windows-desktop.yml 构建 Windows 产物（等待最长 ${windowsTimeoutMin} 分钟；期间可 Ctrl-C，稍后 --from windows 续等）`);
  if (activeSet.has('promote')) log(`  核对双平台 9 个产物（macOS 6 + Windows 3，latest.json 共用）+ latest.json 含 darwin-aarch64 / windows-x86_64 且 url 为规范更新包名 → 草稿转正为 Latest`);
  if (activeSet.has('deploy')) log('  deploy/：推送 note-deploy；本机已配置自部署时顺带 selfhost:upgrade --reuse-dist');
  log('\ndry-run 未写入任何文件。正式执行：pnpm release <版本>（去掉 --dry-run）');
  process.exit(0);
}

const runners = { preflight, bump, verify, e2e, bundle, commit, desktop, publish, windows, promote, deploy };
for (const group of groups) {
  if (group.length > 1) await runParallel(group);
  else step(group[0], runners[group[0]]);
}

log('\n发版流程完成 ✅');
printTimings();
log(`  版本：v${version}；tag：${tag}`);
if (activeSet.has('promote')) {
  log(`  GitHub Release：https://github.com/${REPO}/releases/tag/${tag}（Latest 正式版，双平台产物齐全）`);
} else if (activeSet.has('publish')) {
  log(`  草稿 Release（未公开）：https://github.com/${REPO}/releases/tag/${tag}；补齐 Windows 并转正：pnpm release --from windows`);
} else if (activeSet.has('windows')) {
  log('  尚未推送到 GitHub Release；补跑：pnpm release --from publish');
} else {
  log('  本次未包含 publish / windows / promote 阶段（GitHub Release 状态未改动）');
}
const dirtyAfter = git(['status', '--porcelain']).stdout.trim();
if (dirtyAfter) log(`  ⚠ 工作区仍有未提交改动：\n${dirtyAfter.split('\n').slice(0, 8).join('\n')}`);
