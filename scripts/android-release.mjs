#!/usr/bin/env node
/**
 * Android 发布产物工具（docs/release.md「Android 客户端构建与发布」）：
 *   version-code --version <x.y.z>            打印期望的 versionCode（major*1_000_000 + minor*1_000 + patch）
 *   stage --apk <raw.apk> --version <v> --out <dir> [--debug]
 *                                             复制为 Note_<v>_arm64-v8a.apk（debug 为 …-debug.apk）并写 SHA256SUMS.txt
 *   verify-assets --dir <dir> --version <v>   核对暂存目录：APK 命名 + SHA256SUMS.txt 哈希一致
 *   verify-apk --apk <path> --version <v> [--sums <file>] [--aapt2 <bin>] [--apksigner <bin>]
 *                                             用 aapt2 / apksigner 核对包名、versionName、versionCode、arm64-v8a 与 v2+ 签名
 * 只做本地校验与暂存（不联网）；CI 在 android.yml 的作业内调用。
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  parseApkBadging,
  parseApkSignature,
  verifyApkAssets,
  verifyApkMetadata,
  androidAssetNames,
  androidVersionCode,
} from './android-release-lib.mjs';

function fail(msg) {
  process.stderr.write(`\n✗ ${msg}\n`);
  process.exit(1);
}

function optionValue(argv, name) {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : null;
}

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function listFiles(dir) {
  return readdirSync(dir).filter((name) => !name.startsWith('.'));
}

/** 在 ANDROID_SDK_ROOT / ANDROID_HOME 的 build-tools 里找最新版工具 */
function findBuildTool(name) {
  const roots = [process.env.ANDROID_SDK_ROOT, process.env.ANDROID_HOME].filter(Boolean);
  for (const root of roots) {
    const buildTools = join(root, 'build-tools');
    if (!existsSync(buildTools)) continue;
    const versions = readdirSync(buildTools).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    for (let i = versions.length - 1; i >= 0; i -= 1) {
      const candidate = join(buildTools, versions[i], name);
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function runTool(bin, args) {
  const res = spawnSync(bin, args, { encoding: 'utf8', timeout: 60000 });
  if (res.error) fail(`${bin} 执行失败：${res.error.message ?? res.error}`);
  return res;
}

function cmdVersionCode(argv) {
  const version = optionValue(argv, '--version');
  if (!version) fail('version-code 需要 --version <x.y.z>');
  try {
    process.stdout.write(`${androidVersionCode(version)}\n`);
  } catch (err) {
    fail(err.message);
  }
}

function cmdStage(argv) {
  const version = optionValue(argv, '--version');
  const apk = optionValue(argv, '--apk');
  const out = optionValue(argv, '--out');
  if (!version || !apk || !out) fail('stage 需要 --apk <path> --version <x.y.z> --out <dir>');
  if (!existsSync(apk)) fail(`找不到 APK：${apk}`);
  const debug = argv.includes('--debug');
  const names = androidAssetNames(version);
  const assetName = debug ? names.apk.replace(/\.apk$/, '-debug.apk') : names.apk;
  mkdirSync(resolve(out), { recursive: true });
  const target = join(resolve(out), assetName);
  copyFileSync(apk, target);
  const hash = sha256File(target);
  writeFileSync(join(resolve(out), names.sha256), `${hash}  ${assetName}\n`);
  process.stdout.write(`${assetName}\nSHA256 ${hash}\n`);
}

function cmdVerifyAssets(argv) {
  const version = optionValue(argv, '--version');
  const dir = optionValue(argv, '--dir');
  if (!version || !dir) fail('verify-assets 需要 --dir <dir> --version <x.y.z>');
  if (!existsSync(dir)) fail(`找不到目录：${dir}`);
  const names = androidAssetNames(version);
  const files = listFiles(dir);
  const sumsPath = join(dir, names.sha256);
  const sums = existsSync(sumsPath) ? readFileSync(sumsPath, 'utf8') : '';
  const apkPath = join(dir, names.apk);
  const apkSha256 = existsSync(apkPath) ? sha256File(apkPath) : null;
  const issues = verifyApkAssets({ version, fileNames: files, sums, apkSha256 });
  if (issues.length) fail(`Android 发布资产不合规：\n - ${issues.join('\n - ')}`);
  process.stdout.write(`OK ${names.apk}（SHA256 ${apkSha256}，与 ${names.sha256} 一致）\n`);
}

function cmdVerifyApk(argv) {
  const version = optionValue(argv, '--version');
  const apk = optionValue(argv, '--apk');
  if (!version || !apk) fail('verify-apk 需要 --apk <path> --version <x.y.z>');
  if (!existsSync(apk)) fail(`找不到 APK：${apk}`);
  const aapt2 = optionValue(argv, '--aapt2') ?? findBuildTool('aapt2');
  const apksigner = optionValue(argv, '--apksigner') ?? findBuildTool('apksigner');
  if (!aapt2) fail('找不到 aapt2（设 ANDROID_SDK_ROOT / ANDROID_HOME 或传 --aapt2）');
  if (!apksigner) fail('找不到 apksigner（设 ANDROID_SDK_ROOT / ANDROID_HOME 或传 --apksigner）');
  const badgingRes = runTool(aapt2, ['dump', 'badging', apk]);
  const signRes = runTool(apksigner, ['verify', '--verbose', apk]);
  const badging = parseApkBadging(badgingRes.stdout);
  const signature = parseApkSignature(`${signRes.stdout}\n${signRes.stderr}`);
  if (signRes.status !== 0) signature.verified = false;
  const issues = verifyApkMetadata({ version, badging, signature });
  const sumsPath = optionValue(argv, '--sums');
  if (sumsPath) {
    const sums = existsSync(sumsPath) ? readFileSync(sumsPath, 'utf8') : '';
    const actualName = apk.split('/').pop();
    const asset = verifyApkAssets({
      version,
      fileNames: [actualName],
      sums,
      apkSha256: sha256File(apk),
      assetName: actualName,
    });
    if (!existsSync(sumsPath)) issues.push(`找不到校验文件：${sumsPath}`);
    else issues.push(...asset);
  }
  if (issues.length) fail(`APK 校验未通过（${apk}）：\n - ${issues.join('\n - ')}`);
  process.stdout.write(
    `OK ${badging.packageName} versionName=${badging.versionName} versionCode=${badging.versionCode} ` +
      `native=${badging.nativeCodes.join(',')} 签名方案=${signature.strongSchemes.join(',')} ` +
      `SHA256=${sha256File(apk)}\n`,
  );
}

const argv = process.argv.slice(2);
const command = argv.find(
  (a, i) =>
    !a.startsWith('--') &&
    !['--version', '--apk', '--out', '--dir', '--sums', '--aapt2', '--apksigner'].includes(argv[i - 1]),
);
const commands = {
  'version-code': cmdVersionCode,
  stage: cmdStage,
  'verify-assets': cmdVerifyAssets,
  'verify-apk': cmdVerifyApk,
};
if (!command || !commands[command]) {
  fail(`用法：node scripts/android-release.mjs <${Object.keys(commands).join('|')}> …（见文件头注释）`);
}
commands[command](argv);
