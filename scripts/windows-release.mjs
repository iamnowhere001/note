#!/usr/bin/env node
/**
 * Windows 桌面端产物整理与发布脚本（真实打包在 GitHub Actions windows-latest，见 .github/workflows/windows-desktop.yml）。
 * 本机（macOS/Linux）可用于 dry-run 与用临时目录模拟全链路：
 *   prepare  校验 bundle/nsis 产物 → 按规范名暂存 note-<v>-windows-x64-setup.exe（+ .sig / .sha256）+ latest-windows.json（windows-x86_64 片段）
 *   merge    把 Windows 片段合并进已有 latest.json（保留 macOS 条目与 notes / pub_date）
 *   publish  下载 Release 上已有 latest.json → 合并 → 上传规范名 Windows 产物与合并后的 latest.json（--dry-run 只打印计划）
 *   chain    本地全链路演练：prepare → merge（对给定已有 latest.json）→ publish 计划
 *   verify   从 Release（可为草稿）下载 latest.json，校验 version 与 darwin-aarch64 / windows-x86_64 两个平台齐全（CI 作业内兜底）
 * 选项：--dry-run · --bundle-dir <dir>（默认 target/release/bundle）· --version <x.y.z>（默认读 tauri.conf.json）
 *       --out <dir|file> · --existing <latest.json> · --fragment <file> · --pub-date <iso> · --tag <v…> · --repo <slug>
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RELEASE_PLATFORM_KEYS, manifestNotes, releaseManifestIssues } from './release-lib.mjs';
import {
  REPO_SLUG,
  WINDOWS_FRAGMENT_NAME,
  WINDOWS_PLATFORM_KEY,
  buildWindowsFragment,
  mergeWindowsManifest,
  missingWindowsArtifacts,
  pickWindowsArtifacts,
  windowsAssetUrl,
  windowsStagedNames,
} from './windows-release-lib.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const command = argv[0] && !argv[0].startsWith('--') ? argv[0] : '';
const dryRun = argv.includes('--dry-run');
const valueOf = (name) => {
  const i = argv.indexOf(name);
  if (i < 0) return null;
  const v = argv[i + 1];
  return v && !v.startsWith('--') ? v : null;
};

function fail(msg) {
  process.stderr.write(`\n✗ ${msg}\n`);
  process.exit(1);
}

const log = (msg) => console.log(msg);
const rel = (path) => (path.startsWith(`${ROOT}/`) ? relative(ROOT, path) : path);

function repoVersion() {
  const conf = JSON.parse(readFileSync(join(ROOT, 'apps/desktop/src-tauri/tauri.conf.json'), 'utf8'));
  const v = String(conf.version ?? '').trim();
  if (!/^\d+\.\d+\.\d+$/.test(v)) fail(`tauri.conf.json 的 version 无效：${v || '缺失'}`);
  return v;
}

function resolveVersion() {
  const v = valueOf('--version') ?? repoVersion();
  if (!/^\d+\.\d+\.\d+$/.test(v)) fail(`--version 无效：${v}`);
  return v;
}

function resolveBundleDir() {
  return resolve(process.cwd(), valueOf('--bundle-dir') ?? 'target/release/bundle');
}

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

/** 校验 bundle/nsis 产物并返回文件名；任何缺失都直接退出 */
function requireArtifacts(bundleDir, version) {
  const nsisDir = join(bundleDir, 'nsis');
  if (!existsSync(nsisDir)) fail(`找不到 Windows 产物目录：${nsisDir}（Windows 构建产物应位于 bundle/nsis）`);
  const picked = pickWindowsArtifacts(readdirSync(nsisDir), version);
  const missing = missingWindowsArtifacts(picked);
  if (missing.length) {
    fail(`缺少 v${version} 的 Windows 产物（${nsisDir}）：\n - ${missing.join('\n - ')}\n请确认 Windows 构建带上了 TAURI_SIGNING_PRIVATE_KEY（生成 .sig）且版本一致。`);
  }
  return {
    nsisDir,
    installer: join(nsisDir, picked.installer),
    updater: join(nsisDir, picked.updater),
    signature: join(nsisDir, picked.signature),
    names: picked,
  };
}

function prepare({ bundleDir, version, outDir, pubDate, repoSlug, quiet = false }) {
  const out = outDir ?? join(bundleDir, 'windows');
  const nsisDir = join(bundleDir, 'nsis');
  if (dryRun) {
    log(`[prepare][dry-run] 将检查 ${rel(nsisDir)} 下的 Note_${version}_*-setup.exe 与 *.sig（或 *.nsis.zip + *.sig）`);
    log(`[prepare][dry-run] 将按规范名暂存到 ${rel(out)}/（note-${version}-windows-x64-setup.exe、.sig、.sha256）并写入 ${WINDOWS_FRAGMENT_NAME}`);
    return null;
  }
  const artifacts = requireArtifacts(bundleDir, version);
  const signature = readFileSync(artifacts.signature, 'utf8').trim();
  if (!signature) fail(`更新包签名为空：${artifacts.signature}`);
  mkdirSync(out, { recursive: true });
  const staged = windowsStagedNames(version, artifacts.names);
  const stagedPaths = {
    installer: join(out, staged.installer),
    updater: join(out, staged.updater),
    signature: join(out, staged.signature),
    sha256: join(out, staged.sha256),
  };
  copyFileSync(artifacts.installer, stagedPaths.installer);
  if (stagedPaths.updater !== stagedPaths.installer) copyFileSync(artifacts.updater, stagedPaths.updater);
  copyFileSync(artifacts.signature, stagedPaths.signature);
  writeFileSync(stagedPaths.sha256, `${sha256File(stagedPaths.installer)}  ${staged.installer}\n`);
  const date = pubDate ?? new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const notes = manifestNotes(readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8'), version);
  const fragment = buildWindowsFragment({
    version,
    notes,
    pubDate: date,
    signature,
    url: windowsAssetUrl(repoSlug, version, staged.updater),
  });
  const fragmentPath = join(out, WINDOWS_FRAGMENT_NAME);
  writeFileSync(fragmentPath, `${JSON.stringify(fragment, null, 2)}\n`);
  if (!quiet) {
    log(`Windows 产物就绪（v${version}）：`);
    log(`  安装包：${rel(stagedPaths.installer)}`);
    log(`  更新包：${rel(stagedPaths.updater)}（签名 ${rel(stagedPaths.signature)}）`);
    log(`  校验和：${rel(stagedPaths.sha256)}`);
    log(`  更新片段：${rel(fragmentPath)} → ${WINDOWS_PLATFORM_KEY}`);
  }
  return { ...artifacts, staged, stagedPaths, fragmentPath };
}

function merge({ existingPath, fragmentPath, outPath }) {
  if (!existingPath || !fragmentPath) fail('merge 需要 --existing <latest.json> 与 --fragment <latest-windows.json>');
  const out = outPath ?? join(dirname(fragmentPath), 'latest.json');
  if (dryRun) {
    log(`[merge][dry-run] 将把 ${rel(fragmentPath)} 的 ${WINDOWS_PLATFORM_KEY} 合并进 ${rel(existingPath)}，写出 ${rel(out)}`);
    return null;
  }
  if (!existsSync(existingPath)) fail(`找不到已有 latest.json：${existingPath}`);
  if (!existsSync(fragmentPath)) fail(`找不到 Windows 片段：${fragmentPath}`);
  let merged;
  try {
    merged = mergeWindowsManifest(JSON.parse(readFileSync(existingPath, 'utf8')), JSON.parse(readFileSync(fragmentPath, 'utf8')));
  } catch (err) {
    fail(err.message);
  }
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(merged, null, 2)}\n`);
  log(`已合并更新清单：${rel(out)}（平台：${Object.keys(merged.platforms).join(', ')}）`);
  return merged;
}

function gh(args, { allowFail = false } = {}) {
  const res = spawnSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (res.error) {
    if (allowFail) return { status: 1, stderr: String(res.error.message ?? res.error) };
    fail(`无法执行 gh：${res.error.message ?? res.error}`);
  }
  return { status: res.status ?? 1, stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
}

function publish({ bundleDir, version, planOnly = false }) {
  const tag = valueOf('--tag') ?? `v${version}`;
  const repoSlug = valueOf('--repo') ?? REPO_SLUG;
  const windowsDir = join(bundleDir, 'windows');
  const fragmentPath = join(windowsDir, WINDOWS_FRAGMENT_NAME);
  const nsisDir = join(bundleDir, 'nsis');
  const placeholder = windowsStagedNames(version, {});
  if (dryRun || planOnly) {
    const expected = { ...placeholder };
    if (existsSync(nsisDir)) {
      const picked = pickWindowsArtifacts(readdirSync(nsisDir), version);
      if (picked.installer) Object.assign(expected, windowsStagedNames(version, picked));
    }
    const stagedDir = join(windowsDir, '');
    const p = (name) => rel(join(stagedDir, name));
    log(`[publish${planOnly ? '' : ' · dry-run'}] Release ${tag}（${repoSlug}）：`);
    log(`  $ gh release download ${tag} --repo ${repoSlug} --pattern latest.json --dir <tmp>（已有清单必须与 v${version} 同版本）`);
    log(`  node scripts/windows-release.mjs merge --existing <tmp>/latest.json --fragment ${rel(fragmentPath)} --out <tmp>/upload/latest.json`);
    const planFiles = [...new Set([expected.installer, expected.updater, expected.signature, expected.sha256])].map(p).join(' ');
    log(`  $ gh release upload ${tag} --repo ${repoSlug} --clobber ${planFiles}`);
    log(`  $ gh release upload ${tag} --repo ${repoSlug} --clobber <tmp>/upload/latest.json（最后上传，避免清单先于产物可见）`);
    return null;
  }
  const artifacts = requireArtifacts(bundleDir, version);
  const staged = windowsStagedNames(version, artifacts.names);
  const stagedPaths = {
    installer: join(windowsDir, staged.installer),
    updater: join(windowsDir, staged.updater),
    signature: join(windowsDir, staged.signature),
    sha256: join(windowsDir, staged.sha256),
  };
  if (!existsSync(stagedPaths.installer) || !existsSync(stagedPaths.signature) || !existsSync(stagedPaths.sha256) || !existsSync(fragmentPath)) {
    fail(`缺少 prepare 产物（${rel(windowsDir)}）：请先运行 node scripts/windows-release.mjs prepare --bundle-dir <dir> --version ${version}`);
  }
  const fragment = JSON.parse(readFileSync(fragmentPath, 'utf8'));
  let existing;
  try {
    existing = JSON.parse(readFileSync(join(bundleDir, 'latest.json'), 'utf8'));
  } catch {
    existing = null;
  }
  // 若本地没有现成的 latest.json（常见于 CI），从 Release 下载已有清单再合并（保留 macOS 条目）
  const tmp = mkdtempSync(join(tmpdir(), 'note-win-release-'));
  try {
    let existingPath = join(bundleDir, 'latest.json');
    if (!existing) {
      const downloadDir = join(tmp, 'download');
      mkdirSync(downloadDir, { recursive: true });
      existingPath = join(downloadDir, 'latest.json');
      log(`下载 Release ${tag} 上已有 latest.json…`);
      const dl = gh(['release', 'download', tag, '--repo', repoSlug, '--pattern', 'latest.json', '--dir', downloadDir, '--clobber']);
      if (dl.status !== 0) {
        fail(`下载 latest.json 失败（Release ${tag} 必须已由 macOS 发布创建）：${(dl.stderr || dl.stdout).trim().slice(0, 400)}`);
      }
      if (!existsSync(existingPath)) fail(`Release ${tag} 上找不到 latest.json`);
      existing = JSON.parse(readFileSync(existingPath, 'utf8'));
    }
    let merged;
    try {
      merged = mergeWindowsManifest(existing, fragment);
    } catch (err) {
      fail(err.message);
    }
    // 上传前先自检：合并后的清单必须同时含 macOS 与 Windows 两个平台且版本一致（缺 macOS 条目说明先传的不是本版本的清单）
    const issues = releaseManifestIssues(merged, version);
    if (issues.length) fail(`合并后的 latest.json 不完整，拒绝上传：\n - ${issues.join('\n - ')}`);
    const uploadDir = join(tmp, 'upload');
    mkdirSync(uploadDir, { recursive: true });
    const mergedPath = join(uploadDir, 'latest.json');
    writeFileSync(mergedPath, `${JSON.stringify(merged, null, 2)}\n`);
    log('上传 Windows 产物到 GitHub Release…');
    const uploadFiles = [...new Set([stagedPaths.installer, stagedPaths.updater, stagedPaths.signature, stagedPaths.sha256])];
    const up1 = gh(['release', 'upload', tag, '--repo', repoSlug, '--clobber', ...uploadFiles]);
    if (up1.status !== 0) fail(`上传 Windows 产物失败：${(up1.stderr || up1.stdout).trim().slice(0, 400)}`);
    const up2 = gh(['release', 'upload', tag, '--repo', repoSlug, '--clobber', mergedPath]);
    if (up2.status !== 0) fail(`上传合并后的 latest.json 失败：${(up2.stderr || up2.stdout).trim().slice(0, 400)}`);
    log(`已发布 Windows 产物到 Release ${tag}：${staged.installer}、${staged.signature}、${staged.sha256}、latest.json`);
    return merged;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** 从 Release（可为草稿）下载 latest.json 并校验双平台清单；CI 在合并上传后执行，失败即拦住发布流程转正 */
function verifyRelease({ version }) {
  const tag = valueOf('--tag') ?? `v${version}`;
  const repoSlug = valueOf('--repo') ?? REPO_SLUG;
  const tmp = mkdtempSync(join(tmpdir(), 'note-win-verify-'));
  try {
    const dl = gh(['release', 'download', tag, '--repo', repoSlug, '--pattern', 'latest.json', '--dir', tmp, '--clobber']);
    if (dl.status !== 0) fail(`下载 latest.json 失败（Release ${tag}）：${(dl.stderr || dl.stdout).trim().slice(0, 400)}`);
    const file = join(tmp, 'latest.json');
    if (!existsSync(file)) fail(`Release ${tag} 上找不到 latest.json`);
    let manifest;
    try {
      manifest = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      fail(`Release ${tag} 的 latest.json 不是合法 JSON`);
    }
    const issues = releaseManifestIssues(manifest, version);
    if (issues.length) fail(`更新清单核验失败（${tag}）：\n - ${issues.join('\n - ')}`);
    log(`更新清单核验通过（${tag}）：version=${version}，平台 ${RELEASE_PLATFORM_KEYS.join('、')} 齐全`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function chain(bundleDir, version) {
  const existingPath = valueOf('--existing') ?? join(bundleDir, 'latest.json');
  const outDir = valueOf('--out') ? resolve(process.cwd(), valueOf('--out')) : join(bundleDir, 'windows');
  const prepared = prepare({ bundleDir, version, outDir, pubDate: valueOf('--pub-date'), repoSlug: valueOf('--repo'), quiet: false });
  if (!existsSync(existingPath)) fail(`local chain 需要已有 latest.json（--existing）：${existingPath}`);
  const fragmentPath = prepared?.fragmentPath ?? join(outDir, WINDOWS_FRAGMENT_NAME);
  const mergedPath = join(outDir, 'latest.json');
  if (prepared) merge({ existingPath, fragmentPath, outPath: mergedPath });
  else log(`[chain][dry-run] 将把 ${rel(fragmentPath)} 合并进 ${rel(existingPath)}，写出 ${rel(mergedPath)}`);
  // 本地 chain 永不联网：合并完成后只打印 publish 计划（真正上传在 Actions 或手动执行 publish）
  publish({ bundleDir, version, planOnly: true });
}

const bundleDir = resolveBundleDir();
const version = resolveVersion();
if (command === 'prepare') {
  prepare({ bundleDir, version, outDir: valueOf('--out') ? resolve(process.cwd(), valueOf('--out')) : undefined, pubDate: valueOf('--pub-date'), repoSlug: valueOf('--repo') });
} else if (command === 'merge') {
  merge({ existingPath: valueOf('--existing'), fragmentPath: valueOf('--fragment'), outPath: valueOf('--out') ? resolve(process.cwd(), valueOf('--out')) : null });
} else if (command === 'publish') {
  publish({ bundleDir, version });
} else if (command === 'chain') {
  chain(bundleDir, version);
} else if (command === 'verify') {
  verifyRelease({ version });
} else {
  fail('用法：node scripts/windows-release.mjs <prepare|merge|publish|chain|verify> [选项]（见脚本顶部注释）');
}