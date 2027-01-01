/**
 * Android 发布校验纯函数（scripts/android-release.mjs 与单测共用）：
 *   - 解析 `aapt2 dump badging`（包名 / versionName / versionCode / 原生架构 / 权限）
 *   - 解析 `apksigner verify --verbose`（是否通过、是否含 v2+ 签名方案）
 *   - 校验 APK 元数据与暂存产物（Note_<v>_arm64-v8a.apk + SHA256SUMS.txt）
 * 纯函数、不读写文件、不联网。
 */
import { ANDROID_APPLICATION_ID, ANDROID_ASSET_ARCH, androidAssetNames, androidVersionCode } from './release-lib.mjs';

export { ANDROID_APPLICATION_ID, ANDROID_ASSET_ARCH, androidAssetNames, androidVersionCode };

/** 解析 aapt2 dump badging 输出；缺 package 行返回 null */
export function parseApkBadging(text) {
  const src = String(text ?? '');
  const pkg = /^package:\s+name='([^']+)'\s+versionCode='(\d+)'\s+versionName='([^']+)'/m.exec(src);
  if (!pkg) return null;
  const native = /^native-code:\s*(.+)$/m.exec(src);
  const nativeCodes = native ? [...native[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];
  const minSdk = /^sdkVersion:'(\d+)'/m.exec(src);
  const targetSdk = /^targetSdkVersion:'(\d+)'/m.exec(src);
  const permissions = [...src.matchAll(/^uses-permission:\s+name='([^']+)'/gm)].map((m) => m[1]);
  return {
    packageName: pkg[1],
    versionCode: Number(pkg[2]),
    versionName: pkg[3],
    nativeCodes,
    minSdk: minSdk ? Number(minSdk[1]) : null,
    targetSdk: targetSdk ? Number(targetSdk[1]) : null,
    permissions,
  };
}

/** 解析 apksigner verify --verbose 输出：只有验签通过且含 v2+ 方案才算满足（Android 11+ 安装要求） */
export function parseApkSignature(text) {
  const src = String(text ?? '');
  const verified = /^Verifies$/m.test(src);
  const schemes = [...src.matchAll(/^Verified using (v[\d.]+) scheme[^:]*:\s*(true|false)$/gm)]
    .filter((m) => m[2] === 'true')
    .map((m) => m[1]);
  const strongSchemes = schemes.filter((s) => s !== 'v1');
  return { verified: verified && strongSchemes.length > 0, schemes, strongSchemes };
}

/** 校验 APK 元数据（包名 / versionName / versionCode / arm64-v8a / v2+ 签名 / 必需权限）；返回问题列表 */
export function verifyApkMetadata({ version, badging, signature }) {
  if (!badging) return ['无法解析 aapt2 dump badging 输出'];
  const issues = [];
  const expectedCode = androidVersionCode(version);
  if (badging.packageName !== ANDROID_APPLICATION_ID) {
    issues.push(`包名应为 ${ANDROID_APPLICATION_ID}，实际 ${badging.packageName}`);
  }
  if (badging.versionName !== version) {
    issues.push(`versionName 应为 ${version}，实际 ${badging.versionName}`);
  }
  if (badging.versionCode !== expectedCode) {
    issues.push(
      `versionCode 应为 ${expectedCode}（major*1_000_000 + minor*1_000 + patch），实际 ${badging.versionCode}`,
    );
  }
  if (!badging.nativeCodes.includes(ANDROID_ASSET_ARCH)) {
    issues.push(`缺少 ${ANDROID_ASSET_ARCH} 原生库（实际：${badging.nativeCodes.join(', ') || '无'}）`);
  }
  if (!badging.permissions.includes('android.permission.INTERNET'))
    issues.push('缺少 android.permission.INTERNET 权限');
  if (!badging.permissions.includes('android.permission.POST_NOTIFICATIONS')) {
    issues.push('缺少 android.permission.POST_NOTIFICATIONS 权限（每日回顾通知）');
  }
  if (!signature?.verified) {
    issues.push(`APK 未通过 v2+ 签名校验（已验方案：${(signature?.schemes ?? []).join(', ') || '无'}）`);
  }
  return issues;
}

/** 解析 `sha256sum` 风格的 SHA256SUMS.txt（`<64位hex>  <文件名>`）；返回 文件名 → 小写哈希 */
export function parseSha256Sums(text) {
  const map = new Map();
  for (const raw of String(text ?? '').split('\n')) {
    const m = /^([0-9a-fA-F]{64})\s+\*?(.+?)\s*$/.exec(raw.trim());
    if (m) map.set(m[2], m[1].toLowerCase());
  }
  return map;
}

/** 校验暂存目录的资产：APK 命名规范、SHA256SUMS.txt 存在且记录的哈希与实际 APK 一致 */
export function verifyApkAssets({ version, fileNames, sums, apkSha256, assetName }) {
  const issues = [];
  const names = androidAssetNames(version);
  const apkName = assetName ?? names.apk;
  const have = new Set((fileNames ?? []).map(String));
  if (!have.has(apkName)) issues.push(`缺少 APK：${apkName}`);
  // 指定 assetName 时调用方只传单个 APK 文件名（verify-apk 用），目录级校验才要求 SHA256SUMS.txt 在列表里
  if (!assetName && !have.has(names.sha256)) issues.push(`缺少校验文件：${names.sha256}`);
  const recorded = parseSha256Sums(sums).get(apkName);
  if (!recorded) issues.push(`${names.sha256} 里找不到 ${apkName} 的哈希`);
  else if (apkSha256 && recorded !== String(apkSha256).toLowerCase()) {
    issues.push(`${apkName} 的 SHA256 与 ${names.sha256} 不一致`);
  }
  return issues;
}
