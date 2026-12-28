/**
 * Windows 桌面发布纯函数库（被 scripts/windows-release.mjs 与单测共用）：
 *   - 按版本号与产物形态识别 NSIS 安装包 / 更新包 / 更新包签名（不写死 arch token）
 *   - 生成 Windows 更新包下载 URL 与 `latest.json` 片段（`windows-x86_64`）
 *   - 把 Windows 条目合并进既有 `latest.json`（保留 macOS 条目与 `notes` / `pub_date`）
 * 纯函数、不读写文件、不联网。
 */

import { PRODUCT_SLUG, WINDOWS_ASSET_ARCH, windowsAssetNames } from './release-lib.mjs';

export const WINDOWS_PLATFORM_KEY = 'windows-x86_64';
export const WINDOWS_FRAGMENT_NAME = 'latest-windows.json';
export const REPO_SLUG = 'iamnowhere001/note';

/**
 * 暂存发布名（与 macOS 侧对齐：note-<version>-windows-x64-setup.exe + .sig + .sha256）：
 *   - Tauri 2 安装包本身即更新包 → 安装包、更新包、签名都落到同一个规范名上
 *   - 旧版 nsis.zip 更新包 → 安装包用 .exe 规范名，更新包与签名用 .nsis.zip 规范名
 */
export function windowsStagedNames(version, picked) {
  const names = windowsAssetNames(version, WINDOWS_ASSET_ARCH);
  const legacyZip = Boolean(picked?.updater && /\.zip$/i.test(picked.updater) && picked.updater !== picked.installer);
  const updater = legacyZip ? `${PRODUCT_SLUG}-${version}-windows-${WINDOWS_ASSET_ARCH}-setup.nsis.zip` : names.installer;
  return {
    installer: names.installer,
    updater,
    signature: `${updater}.sig`,
    sha256: names.sha256,
  };
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 从 `bundle/nsis` 的文件名列表里按版本号挑出 Windows 产物：
 *   - 安装包：`Note_<version>_<arch>-setup.exe`
 *   - 更新包：Tauri 2 真实输出以安装包本身作为 NSIS 更新包（签名为 `-setup.exe.sig`）；
 *     若未来/旧版产物提供 `-setup.nsis.zip`，则优先使用 zip
 *   - 签名：`<更新包>.sig`
 * 找不到的字段返回 null，由调用方汇总报错。
 */
export function pickWindowsArtifacts(fileNames, version) {
  const names = (fileNames ?? []).map((n) => String(n));
  const v = escapeRegExp(String(version ?? '').trim());
  if (!v) throw new Error('版本号不能为空');
  const installerRe = new RegExp(`^Note_${v}_.+-setup\\.exe$`);
  const updaterRe = new RegExp(`^Note_${v}_.+-setup\\.(?:nsis\\.)?zip$`);
  const installer = names.find((n) => installerRe.test(n)) ?? null;
  const zip = names.find((n) => updaterRe.test(n)) ?? null;
  const updater = zip ?? installer;
  const signature = updater && names.includes(`${updater}.sig`) ? `${updater}.sig` : null;
  return { installer, updater, signature };
}

/** 汇总缺失的 Windows 产物（中文标签，供 CLI 报错与测试断言） */
export function missingWindowsArtifacts(picked) {
  const missing = [];
  if (!picked?.installer) missing.push('安装包（Note_<version>_<arch>-setup.exe）');
  if (!picked?.updater) missing.push('更新包（Note_<version>_<arch>-setup.exe 或 -setup.nsis.zip）');
  if (!picked?.signature) missing.push('更新包签名（<更新包>.sig，Tauri 2 为 -setup.exe.sig）');
  return missing;
}

/** GitHub Release 资产下载 URL（文件名原样做 URL 编码） */
export function windowsAssetUrl(repoSlug, version, fileName) {
  const slug = String(repoSlug ?? '').trim() || REPO_SLUG;
  return `https://github.com/${slug}/releases/download/v${version}/${encodeURIComponent(fileName)}`;
}

/** Windows 更新清单片段（单独写盘供预览 / 合并；最终以 mergeWindowsManifest 的结果为准） */
export function buildWindowsFragment({ version, notes, pubDate, signature, url, platformKey = WINDOWS_PLATFORM_KEY }) {
  if (!signature) throw new Error('WINDOWS_FRAGMENT_INVALID：更新包签名为空');
  if (!url) throw new Error('WINDOWS_FRAGMENT_INVALID：更新包 URL 为空');
  return {
    version,
    notes,
    pub_date: pubDate,
    platforms: {
      [platformKey]: { signature, url },
    },
  };
}

/**
 * 把 Windows 片段合并进已有 latest.json：
 *   - 顶层 `version` / `notes` / `pub_date` 以既有清单为准（不因 Windows 构建时间而抖动，客户端看到的更新说明保持不变）
 *   - 保留所有其它平台条目（如 darwin-aarch64），只新增或替换 `platforms[platformKey]`
 *   - 不修改入参对象；版本不一致或片段不完整时抛错
 */
export function mergeWindowsManifest(existing, fragment, { platformKey = WINDOWS_PLATFORM_KEY } = {}) {
  if (!existing || typeof existing !== 'object' || Array.isArray(existing)) {
    throw new Error('WINDOWS_MANIFEST_INVALID：已有 latest.json 不是合法对象');
  }
  if (!fragment || typeof fragment !== 'object' || Array.isArray(fragment)) {
    throw new Error('WINDOWS_MANIFEST_INVALID：Windows 片段不是合法对象');
  }
  const existingVersion = String(existing.version ?? '').trim();
  const fragmentVersion = String(fragment.version ?? '').trim();
  if (!existingVersion || existingVersion !== fragmentVersion) {
    throw new Error(
      `WINDOWS_MANIFEST_VERSION_MISMATCH：已有 latest.json 版本（${existingVersion || '缺失'}）与 Windows 产物版本（${fragmentVersion || '缺失'}）不一致`,
    );
  }
  const win = fragment.platforms?.[platformKey];
  if (!win || typeof win.signature !== 'string' || !win.signature.trim() || typeof win.url !== 'string' || !win.url.trim()) {
    throw new Error(`WINDOWS_MANIFEST_INVALID：片段缺少 platforms.${platformKey} 的 signature / url`);
  }
  const platforms =
    existing.platforms && typeof existing.platforms === 'object' && !Array.isArray(existing.platforms) ? existing.platforms : {};
  return {
    ...existing,
    platforms: {
      ...platforms,
      [platformKey]: { signature: win.signature.trim(), url: win.url.trim() },
    },
  };
}