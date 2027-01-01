/**
 * 版本发布纯函数库（被 scripts/release-flow.mjs、scripts/release.mjs 与单测共用）：
 *   - 版本号解析与递增（SemVer）
 *   - 五处版本号同步替换（root package.json / desktop package.json / tauri.conf.json / Cargo.toml / worker APP_VERSION）
 *   - CHANGELOG 归档（Unreleased → [x.y.z] - 日期）与版本说明提取
 *   - README「下载安装」段更新
 *   - 发布产物清单
 * 纯函数、不读写文件、不联网。
 */

export const REPO_SLUG = 'iamnowhere001/note';

/** macOS 更新清单平台键（当前只发布 Apple Silicon 包，与 release.mjs 的 darwin-${arch} 一致） */
export const DARWIN_PLATFORM_KEY = 'darwin-aarch64';

/** 需要同时出现在 latest.json 的两个平台键（双平台发布验收用，与运行脚本的机器架构无关） */
export const RELEASE_PLATFORM_KEYS = [DARWIN_PLATFORM_KEY, 'windows-x86_64'];

/** 仓库根下的发布资产暂存目录（macOS 侧按规范名复制副本，上传只取这里） */
export const MACOS_STAGE_REL = 'target/release/bundle/release-assets';

/** 发布资产命名（对齐 Quiet 的 product-version-platform-arch 形式，当前只覆盖 macOS Apple Silicon 与 Windows x64） */
export const PRODUCT_SLUG = 'note';
export const WINDOWS_ASSET_ARCH = 'x64';
/** 发布目标 macOS 架构（只发布 Apple Silicon）：固定常量，不随运行发版脚本的机器架构（process.arch）变化 */
export const MACOS_ASSET_ARCH = 'arm64';

/** 资产名里的 macOS 架构 token：arm64 / x86_64（同时接受 node 架构名与 Tauri bundle 的 aarch64 / x86_64） */
export function macosAssetArch(arch = MACOS_ASSET_ARCH) {
  const raw = String(arch);
  if (raw === 'arm64' || raw === 'aarch64') return 'arm64';
  if (raw === 'x64' || raw === 'x86_64') return 'x86_64';
  return raw;
}

/** macOS 发布资产名：note-<version>-macos-<arch>.{dmg,dmg.sha256,app.tar.gz,app.tar.gz.sha256,app.tar.gz.sig} + latest.json */
export function macosAssetNames(version, arch = MACOS_ASSET_ARCH) {
  const base = `${PRODUCT_SLUG}-${version}-macos-${macosAssetArch(arch)}`;
  return {
    dmg: `${base}.dmg`,
    dmgSha256: `${base}.dmg.sha256`,
    updater: `${base}.app.tar.gz`,
    updaterSha256: `${base}.app.tar.gz.sha256`,
    updaterSig: `${base}.app.tar.gz.sig`,
    manifest: 'latest.json',
  };
}

/** Windows 发布资产名：note-<version>-windows-x64-setup.exe（安装包同时是更新包）+ .sig + .sha256 */
export function windowsAssetNames(version, arch = WINDOWS_ASSET_ARCH) {
  const installer = `${PRODUCT_SLUG}-${version}-windows-${arch}-setup.exe`;
  return {
    installer,
    updater: installer,
    signature: `${installer}.sig`,
    sha256: `${installer}.sha256`,
  };
}

/** Android 包名与发布架构（只出 arm64-v8a，个人自用） */
export const ANDROID_APPLICATION_ID = 'com.note.mobile';
export const ANDROID_ASSET_ARCH = 'arm64-v8a';

/** Android 发布资产名：Note_<version>_arm64-v8a.apk + SHA256SUMS.txt（与 android.yml 产物名一致） */
export function androidAssetNames(version) {
  return { apk: `Note_${version}_${ANDROID_ASSET_ARCH}.apk`, sha256: 'SHA256SUMS.txt' };
}

/**
 * Android versionCode：Tauri CLI 生成规则 `major*1_000_000 + minor*1_000 + patch`（0.2.3 → 2003）。
 * 单调递增才能覆盖升级；minor / patch 必须 < 1000（否则进位串号）。
 */
export function androidVersionCode(version) {
  const v = parseVersion(version);
  if (!v) throw new Error(`无效版本号：${version}`);
  if (v.minor >= 1000 || v.patch >= 1000) {
    throw new Error(`Android versionCode 规则要求 minor / patch < 1000：${version}`);
  }
  return v.major * 1_000_000 + v.minor * 1_000 + v.patch;
}

/** macOS 钥匙串里可能保存 GitHub token 的 service 名（GitHub 桌面端/VS Code 等写入的服务名在前） */
export const GH_KEYCHAIN_SERVICES = ['GitHub - https://api.github.com', 'gh:github.com'];

/** 需要保持版本号一致的仓库文件（相对仓库根；含 Android 移动壳的三处） */
export const VERSION_TARGETS = [
  'package.json',
  'apps/desktop/package.json',
  'apps/desktop/src-tauri/tauri.conf.json',
  'apps/desktop/src-tauri/Cargo.toml',
  'apps/mobile/package.json',
  'apps/mobile/src-tauri/tauri.conf.json',
  'apps/mobile/src-tauri/Cargo.toml',
  'apps/worker/src/types.ts',
];

/**
 * 发版阶段编排：
 *   - e2e 与 desktop 互不依赖（都只依赖 verify 产出的 dist 与 bump 后的版本文件），同时启用时合并为并发组
 *   - publish 只创建草稿 Release 并上传 macOS 产物；windows 触发并等待 Windows 构建；android 触发并等待 Android 构建；promote 核对三平台后转正 Latest
 *   - 跳过前置阶段时自动跳过依赖它的阶段：skip publish → 同时跳过 windows、android、promote；skip windows / skip android → 跳过 promote
 *   - --from 只保留其后的阶段；失败后按提示 --from <阶段> 续跑
 */
const STAGE_DEPENDENTS = { publish: ['windows', 'android', 'promote'], windows: ['promote'], android: ['promote'] };

export function planReleaseSteps({ withE2e = true, skip = [], from = null } = {}) {
  const all = [
    'preflight',
    'bump',
    'verify',
    ...(withE2e ? ['e2e'] : []),
    'desktop',
    'bundle',
    'commit',
    'publish',
    'windows',
    'android',
    'promote',
    'deploy',
  ];
  for (const s of skip) {
    if (!all.includes(s)) throw new Error(`未知阶段：${s}（可用：${all.join(' / ')}）`);
  }
  if (from && !all.includes(from)) {
    throw new Error(`未知 --from 阶段：${from}（可用：${all.join(' / ')}）`);
  }
  const skipped = new Set(skip);
  const impliedSkips = [];
  for (const stage of ['publish', 'windows', 'android']) {
    if (!skipped.has(stage)) continue;
    for (const dep of STAGE_DEPENDENTS[stage]) {
      if (!skipped.has(dep)) {
        skipped.add(dep);
        impliedSkips.push(dep);
      }
    }
  }
  const fromIdx = from ? all.indexOf(from) : 0;
  const active = all.filter((s, i) => i >= fromIdx && !skipped.has(s));
  const activeSet = new Set(active);
  const parallel = withE2e && activeSet.has('e2e') && activeSet.has('desktop') ? ['e2e', 'desktop'] : [];
  const groups = [];
  for (const s of active) {
    if (parallel.includes(s)) {
      if (s === parallel[0]) groups.push(parallel);
      continue;
    }
    groups.push([s]);
  }
  return { all, active, groups, parallel, impliedSkips };
}

export function parseVersion(raw) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(raw ?? '').trim());
  if (!m) return null;
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]) };
}

export function compareVersions(a, b) {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) throw new Error(`无效版本号：${!pa ? a : b}`);
  for (const key of ['major', 'minor', 'patch']) {
    if (pa[key] !== pb[key]) return pa[key] > pb[key] ? 1 : -1;
  }
  return 0;
}

/** spec 可为 patch | minor | major 或显式 x.y.z；结果必须严格大于 current */
export function nextVersion(current, spec) {
  const cur = parseVersion(current);
  if (!cur) throw new Error(`当前版本号无效：${current}`);
  const s = String(spec ?? '').trim();
  let next;
  if (s === 'patch') next = `${cur.major}.${cur.minor}.${cur.patch + 1}`;
  else if (s === 'minor') next = `${cur.major}.${cur.minor + 1}.0`;
  else if (s === 'major') next = `${cur.major + 1}.0.0`;
  else if (parseVersion(s)) next = s;
  else throw new Error(`版本参数无效：${s || '（缺失）'}（可用 patch | minor | major | x.y.z）`);
  if (compareVersions(next, current) <= 0) {
    throw new Error(`新版本 v${next} 必须大于当前版本 v${current}`);
  }
  return next;
}

/** 保持 2 空格缩进与末尾换行（仓库 JSON 统一格式） */
export function bumpJsonVersion(src, version) {
  const obj = JSON.parse(src);
  obj.version = version;
  return `${JSON.stringify(obj, null, 2)}\n`;
}

/** 只替换 apps/worker/src/types.ts 的 APP_VERSION，不动 PROTOCOL 等其它常量 */
export function bumpWorkerTypes(src, version) {
  const re = /(APP_VERSION\s*=\s*')[^']*(')/;
  if (!re.test(src)) throw new Error('apps/worker/src/types.ts 里找不到 APP_VERSION 常量');
  return src.replace(re, `$1${version}$2`);
}

/** 只替换 Cargo.toml 的 [package] 段里的 version，不误改依赖版本 */
export function bumpCargoToml(src, version) {
  const pkgAt = src.indexOf('[package]');
  if (pkgAt < 0) throw new Error('Cargo.toml 里找不到 [package] 段');
  const nextSection = src.indexOf('\n[', pkgAt + 1);
  const end = nextSection < 0 ? src.length : nextSection;
  const head = src.slice(0, pkgAt);
  const section = src.slice(pkgAt, end);
  const re = /^version\s*=\s*"[^"]*"/m;
  if (!re.test(section)) throw new Error('Cargo.toml 的 [package] 段里找不到 version');
  return `${head}${section.replace(re, `version = "${version}"`)}${src.slice(end)}`;
}

/** 同步 Cargo.lock 中指定 crate 的 version（避免 tauri 构建后才弄脏工作区） */
export function bumpCargoLock(src, crateName, version) {
  const re = new RegExp(`(name = "${crateName}"\\nversion = ")[^"]*(")`);
  if (!re.test(src)) return src;
  return src.replace(re, `$1${version}$2`);
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 把 CHANGELOG 的 `## [Unreleased]` 正文归档为 `## [version] - date`，并保留新的空 Unreleased 段。
 * 返回 { content, notes, entries }；Unreleased 为空、缺少该段或版本段已存在时抛错。
 */
export function archiveChangelog(src, version, date) {
  const marker = '## [Unreleased]';
  // 只认行首标题，跳过正文 / 引用里以反引号提到的 `## [Unreleased]`
  const heading = /^## \[Unreleased\][^\n]*$/m.exec(src);
  if (!heading) throw new Error('CHANGELOG.md 缺少 ## [Unreleased] 段');
  const start = heading.index;
  if (new RegExp(`^## \\[${escapeRegExp(version)}\\]`, 'm').test(src)) {
    throw new Error(`CHANGELOG.md 已存在 [${version}] 版本段`);
  }
  const nextAt = src.indexOf('\n## ', start + marker.length);
  const end = nextAt < 0 ? src.length : nextAt + 1;
  const body = src.slice(start + heading[0].length, end).trim();
  if (!body) throw new Error('CHANGELOG.md 的 Unreleased 段为空，没有可发布的变更（先用 pnpm close-card 或手动补充）');
  const header = `## [${version}] - ${date}`;
  const tail = src.slice(end).replace(/^\n+/, '');
  const content = `${src.slice(0, start)}${marker}\n\n${header}\n\n${body}\n\n${tail}`;
  const entries = body.split('\n').filter((l) => /^-\s+/.test(l)).length;
  return { content, notes: body, entries };
}

/** 提取某个已归档版本的变更说明（不含版本标题行） */
export function extractVersionNotes(src, version) {
  const re = new RegExp(`^## \\[${escapeRegExp(version)}\\](?: - [^\\n]*)?\\n`, 'm');
  const m = re.exec(src);
  if (!m) return null;
  const rest = src.slice(m.index + m[0].length);
  const nextAt = rest.search(/^## /m);
  return (nextAt < 0 ? rest : rest.slice(0, nextAt)).trim();
}

/**
 * 应用内更新清单 latest.json 的 notes 字段：取 CHANGELOG 对应版本段（应用内会解析成「更新内容」条目），
 * 找不到版本段时回退为一行版本说明。空字符串或纯空白也走回退。
 */
export function manifestNotes(changelogSrc, version) {
  const section = extractVersionNotes(changelogSrc, version);
  return section && section.length > 0 ? section : `Note v${version}`;
}

/**
 * GitHub Release 中英双语说明（格式对齐 Quiet 发布页：`## 中文` + `## English` 两段列表）：
 *   - 中文段直接取 CHANGELOG 该版本段（单源）：只留 `- ` 条目，去掉 `### Added` 小标题，`**主题**：说明` → `**主题** 说明`
 *   - 英文段取 release-notes/v<version>.en.md：只允许 `- ` 列表项，与中文条目逐条对应（条数必须一致）
 */
export const RELEASE_NOTES_DIR = 'release-notes';

export function releaseNotesTranslationPath(version) {
  return `${RELEASE_NOTES_DIR}/v${version}.en.md`;
}

export function releaseNoteBullets(markdown) {
  const bullets = [];
  for (const raw of String(markdown ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!/^-\s+/.test(line)) continue;
    bullets.push(line.replace(/^-\s+/, '- ').replace(/^(-\s+\*\*[^*]+\*\*)\s*[：:]\s*/, '$1 '));
  }
  return bullets;
}

export function parseReleaseNotesTranslation(src) {
  const issues = [];
  const bullets = [];
  const lines = String(src ?? '').split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    if (!/^-\s+\S/.test(line)) {
      issues.push(`第 ${i + 1} 行不是列表项：${line.slice(0, 40)}`);
      continue;
    }
    bullets.push(`- ${line.slice(1).trim()}`);
  }
  return { bullets, issues };
}

export function buildBilingualReleaseNotes({ zhSection, enSource }) {
  const zh = releaseNoteBullets(zhSection);
  const { bullets: en, issues } = parseReleaseNotesTranslation(enSource);
  const all = [...issues];
  if (!zh.length) all.push('中文段没有条目（CHANGELOG 该版本段缺少 `- ` 列表项）');
  if (!en.length) all.push('英文段没有条目（每行一条 `- **Topic** description`）');
  if (zh.length && en.length && zh.length !== en.length) {
    all.push(`中英条目数不一致：中文 ${zh.length} 条 / 英文 ${en.length} 条（英文需与 CHANGELOG 条目逐条对应）`);
  }
  const content = `## 中文\n\n${zh.join('\n')}\n\n## English\n\n${en.join('\n')}\n`;
  return { ok: all.length === 0, issues: all, content, zhCount: zh.length, enCount: en.length };
}

/** README「下载安装」段（固定格式，发版时整体重写版本号、Release 链接与双平台安装包文件名） */
export function renderDownloadSection(version, repoSlug = REPO_SLUG) {
  const tag = `https://github.com/${repoSlug}/releases/tag/v${version}`;
  const mac = macosAssetNames(version, 'arm64');
  const win = windowsAssetNames(version);
  const android = androidAssetNames(version);
  return (
    `## 下载安装（v${version}）\n\n` +
    `- **macOS（Apple Silicon）**：从 [Releases · v${version}](${tag}) 下载 \`${mac.dmg}\` 与 \`${mac.dmgSha256}\`，在下载目录执行 \`shasum -a 256 -c ${mac.dmgSha256}\` 校验后把 \`Note.app\` 拖进「应用程序」。\n` +
    `- **Windows（x64，Windows 10 及以上）**：从同一 Release 下载 \`${win.installer}\` 与 \`${win.sha256}\`，校验后运行安装（免管理员权限）。\n` +
    `- **Android（arm64-v8a，Android 8 及以上）**：从同一 Release 下载 \`${android.apk}\` 与 \`${android.sha256}\`，校验后安装（不走应用商店）。\n` +
    '- 安装包均未做代码签名：macOS 为 ad-hoc 签名、未公证，首次打开若被 Gatekeeper 拦截，右键「打开」或在「系统设置 → 隐私与安全性」点「仍要打开」，也可执行 `xattr -dr com.apple.quarantine /Applications/Note.app`；Windows 首次运行若被 SmartScreen 拦截，点「更多信息 → 仍要运行」；Android 首次安装需允许「安装未知应用」，HyperOS 如开启「纯净模式」需关闭或安装时选「仍要安装」。\n' +
    '- 完整变更见 [`CHANGELOG.md`](CHANGELOG.md)；Web 版请按下文部署到你自己的 Cloudflare 账号，或本地 `pnpm dev:web`。\n\n'
  );
}

/** README「下载安装（macOS / Windows / Android · v…）」紧凑段（当前 README 结构：位于「## 开始使用」之下；段内不出现空行） */
export function renderDownloadSectionCompact(version, repoSlug = REPO_SLUG) {
  const tag = `[Releases · v${version}](https://github.com/${repoSlug}/releases/tag/v${version})`;
  const mac = macosAssetNames(version, 'arm64');
  const win = windowsAssetNames(version);
  const android = androidAssetNames(version);
  return (
    `### 下载安装（macOS / Windows / Android · v${version}）\n\n` +
    `- **macOS（Apple Silicon）**：从 ${tag} 下载 \`${mac.dmg}\` 和 \`${mac.dmgSha256}\`，在下载目录执行 \`shasum -a 256 -c ${mac.dmgSha256}\` 校验后把 \`Note.app\` 拖进「应用程序」。安装包为 ad-hoc 签名、未公证；首次打开若被 Gatekeeper 拦截：右键「打开」，或在「系统设置 → 隐私与安全性」点「仍要打开」；也可以执行 \`xattr -dr com.apple.quarantine /Applications/Note.app\`。\n` +
    `- **Windows（x64，Windows 10 及以上）**：从同一 Release 下载 \`${win.installer}\` 和 \`${win.sha256}\`，校验后运行安装（免管理员权限）。PowerShell 校验：\`(Get-FileHash .\\${win.installer} -Algorithm SHA256).Hash\` 与 \`Get-Content .\\${win.sha256}\` 里的哈希对照。安装包未签名，首次运行若被 SmartScreen 拦截：点「更多信息 → 仍要运行」；ARM 设备经 x64 模拟运行；WebView2 缺失时安装器自动安装；卸载不删除本地数据。\n` +
    `- **Android（arm64-v8a，Android 8 及以上，小米 / HyperOS 等国产 ROM）**：从同一 Release 下载 \`${android.apk}\` 和 \`${android.sha256}\`，核对哈希后安装（浏览器下载安装包直装，不走应用商店）。首次提示「禁止安装未知应用」时给浏览器 / 文件管理授权「安装未知应用」；HyperOS 若开启「纯净模式」需先关闭或安装时选「仍要安装」，部分版本会二次确认「继续安装」。之后覆盖安装即可保留本地数据（同签名 + 递增 versionCode）；要在后台及时同步与到点提醒，可在「设置 → 应用管理 → Note」把省电策略设为「无限制」并允许自启动（自愿）。\n`
  );
}

/** 英文 README 的下载段（`README_EN.md`，结构与中文紧凑段一一对应） */
export function renderDownloadSectionCompactEn(version, repoSlug = REPO_SLUG) {
  const tag = `[Releases · v${version}](https://github.com/${repoSlug}/releases/tag/v${version})`;
  const mac = macosAssetNames(version, 'arm64');
  const win = windowsAssetNames(version);
  const android = androidAssetNames(version);
  return (
    `### Download (macOS / Windows / Android · v${version})\n\n` +
    `- **macOS (Apple Silicon)**: download \`${mac.dmg}\` and \`${mac.dmgSha256}\` from ${tag}, run \`shasum -a 256 -c ${mac.dmgSha256}\` in the downloads folder to verify, then drag \`Note.app\` into Applications. The app is ad-hoc signed and not notarized; if Gatekeeper blocks the first launch: right-click → Open, or go to System Settings → Privacy & Security → Open Anyway; alternatively run \`xattr -dr com.apple.quarantine /Applications/Note.app\`.\n` +
    `- **Windows (x64, Windows 10 or later)**: download \`${win.installer}\` and \`${win.sha256}\` from the same release, verify and run the installer (no admin rights required). PowerShell check: \`(Get-FileHash .\\${win.installer} -Algorithm SHA256).Hash\` against the hash in \`Get-Content .\\${win.sha256}\`. The installer is unsigned; if SmartScreen blocks the first run, click "More info → Run anyway". ARM devices run it via x64 emulation; the installer adds WebView2 automatically when missing; uninstalling keeps your local data.\n` +
    `- **Android (arm64-v8a, Android 8 or later, Xiaomi / HyperOS and other Chinese ROMs)**: download \`${android.apk}\` and \`${android.sha256}\` from the same release, check the hash and install it directly (no app store). The first install asks you to allow "Install unknown apps" for the browser / file manager; if HyperOS "Pure Mode" is on, turn it off or choose "Install anyway", then confirm "Continue installing" if prompted. Later versions install over the existing app and keep local data (same signing key + higher versionCode). To sync and receive reminders reliably in the background, set Note's battery saver to "No restrictions" and allow autostart in Settings → Apps → Note (optional).\n`
  );
}

export function updateReadmeDownload(src, version, repoSlug = REPO_SLUG) {
  const section = renderDownloadSection(version, repoSlug);
  const existing = /^## 下载安装（v[^）]*）\n[\s\S]*?(?=^## )/m;
  if (existing.test(src)) return src.replace(existing, section);
  const compact = /^### 下载安装（[^）]*）\n\n[\s\S]*?(?=\n\n(?:完整变更见|## |### ))/m;
  if (compact.test(src)) {
    const next = src.replace(compact, renderDownloadSectionCompact(version, repoSlug).trimEnd());
    return next.replace(
      /(<a href="https:\/\/github\.com\/[^"]+\/releases\/tag\/)v\d+\.\d+\.\d+("><strong>下载[^<]*? )v\d+\.\d+\.\d+(<\/strong><\/a>)/,
      `$1v${version}$2v${version}$3`,
    );
  }
  const quickStart = src.indexOf('## 快速开始');
  if (quickStart < 0) throw new Error('README.md 里找不到「## 快速开始」段，无法插入「下载安装」段');
  return `${src.slice(0, quickStart)}${section}${src.slice(quickStart)}`;
}

export function updateReadmeDownloadEn(src, version, repoSlug = REPO_SLUG) {
  const compact = /^### Download \([^)]*\)\n\n[\s\S]*?(?=\n\n(?:Full changelog|## |### ))/m;
  if (!compact.test(src)) throw new Error('README_EN.md 里找不到「### Download (macOS / Windows / Android · v…)」段');
  const next = src.replace(compact, renderDownloadSectionCompactEn(version, repoSlug).trimEnd());
  return next.replace(
    /(<a href="https:\/\/github\.com\/[^"]+\/releases\/tag\/)v\d+\.\d+\.\d+("><strong>Download for desktop )v\d+\.\d+\.\d+(<\/strong><\/a>)/,
    `$1v${version}$2v${version}$3`,
  );
}

/** 本地日期 YYYY-MM-DD（CHANGELOG 归档日期用本地时区，避免 UTC 跨日） */
export function localDateStamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 只接受单行可打印 ASCII 的 token，防止钥匙串里的多行说明/空值被误当凭据 */
export function normalizeGhToken(raw) {
  const token = String(raw ?? '').trim();
  return /^[\x21-\x7e]{20,}$/.test(token) ? token : null;
}

/**
 * 解析 gh 凭据：环境变量 GH_TOKEN/GITHUB_TOKEN → 已登录的 gh → macOS 钥匙串。
 * 返回 { ok, source: 'env' | 'gh' | 'keychain' | 'none', env, service? }；纯函数，便于单测。
 */
export function resolveGhAuth({
  env = {},
  platform = process.platform,
  ghStatusOk = () => false,
  keychainLookup = () => null,
} = {}) {
  const existing = (env.GH_TOKEN ?? '').trim() || (env.GITHUB_TOKEN ?? '').trim();
  if (existing) return { ok: true, source: 'env', env };
  if (ghStatusOk()) return { ok: true, source: 'gh', env };
  if (platform === 'darwin') {
    for (const service of GH_KEYCHAIN_SERVICES) {
      const token = normalizeGhToken(keychainLookup(service));
      if (token) return { ok: true, source: 'keychain', service, env: { ...env, GH_TOKEN: token } };
    }
  }
  return { ok: false, source: 'none', env };
}

/** 发布后核对：expectedPaths 是 releaseAssetPaths() 的结果，actualNames 是 Release 资产文件名列表 */
export function missingReleaseAssets(expectedPaths, actualNames) {
  const have = new Set(actualNames.map((n) => String(n ?? '').trim()).filter(Boolean));
  return expectedPaths.map((p) => p.split('/').pop()).filter((name) => !have.has(name));
}

export function assetArch(arch = MACOS_ASSET_ARCH) {
  return arch === 'arm64' ? 'aarch64' : arch === 'x64' ? 'x86_64' : arch;
}

/** 需要上传到 GitHub Release 的 macOS 产物（相对仓库根） */
/** 发布资产清单（11 个：macOS 6 含 latest.json + Windows 3 独占 + Android 2 独占），供 dry-run 预览与核对共用 */
export function releaseAssetList(version, arch = MACOS_ASSET_ARCH) {
  const mac = macosAssetNames(version, arch);
  const win = windowsAssetNames(version);
  const android = androidAssetNames(version);
  return [
    mac.dmg,
    mac.dmgSha256,
    mac.updater,
    mac.updaterSha256,
    mac.updaterSig,
    win.installer,
    win.signature,
    win.sha256,
    android.apk,
    android.sha256,
    mac.manifest,
  ];
}

export function releaseAssetPaths(version, arch = MACOS_ASSET_ARCH) {
  const names = macosAssetNames(version, arch);
  return [
    `${MACOS_STAGE_REL}/${names.dmg}`,
    `${MACOS_STAGE_REL}/${names.dmgSha256}`,
    `${MACOS_STAGE_REL}/${names.updater}`,
    `${MACOS_STAGE_REL}/${names.updaterSha256}`,
    `${MACOS_STAGE_REL}/${names.updaterSig}`,
    `${MACOS_STAGE_REL}/${names.manifest}`,
  ];
}

/**
 * 双平台发布核对（只比对 Release 资产文件名，不联网）：
 *   - macOS 6 个产物（releaseAssetPaths：dmg / .dmg.sha256 / 更新包 / .sha256 / .sig / latest.json）
 *   - Windows 3 个独占产物（note-<v>-windows-x64-setup.exe / .sig / .sha256；latest.json 与 macOS 共用）
 * 返回缺失的资产名；空数组表示双平台产物齐全。
 */
export function missingDualPlatformAssets(version, actualNames, arch = MACOS_ASSET_ARCH) {
  const names = (actualNames ?? []).map((n) => String(n ?? '').trim()).filter(Boolean);
  const missing = missingReleaseAssets(releaseAssetPaths(version, arch), names);
  const have = new Set(names);
  const win = windowsAssetNames(version);
  if (!have.has(win.installer)) missing.push(win.installer);
  // Tauri 2 的更新包就是安装包（.exe.sig）；旧版 nsis.zip 更新包接受 .nsis.zip.sig
  const zipSig = `${win.installer.replace(/\.exe$/, '.nsis.zip')}.sig`;
  if (!have.has(win.signature) && !have.has(zipSig)) missing.push(win.signature);
  if (!have.has(win.sha256)) missing.push(win.sha256);
  return missing;
}

/**
 * 三平台发布核对：在双平台产物之外再要求 Android 的 2 个独占产物
 * （Note_<v>_arm64-v8a.apk + SHA256SUMS.txt）。用于 promote 转正前的终检。
 */
export function missingAllPlatformAssets(version, actualNames, arch = MACOS_ASSET_ARCH) {
  const missing = missingDualPlatformAssets(version, actualNames, arch);
  const have = new Set((actualNames ?? []).map((n) => String(n ?? '').trim()).filter(Boolean));
  const android = androidAssetNames(version);
  if (!have.has(android.apk)) missing.push(android.apk);
  if (!have.has(android.sha256)) missing.push(android.sha256);
  return missing;
}

/**
 * 校验 latest.json（应用内更新清单）是否可供双平台客户端使用：
 *   - 顶层 version 与目标版本一致
 *   - 每个期望平台键都有非空 signature 与指向 `releases/download/v<version>/` 的 url
 *   - url 的文件名必须是规范化后的更新包名（darwin-aarch64 → note-<v>-macos-arm64.app.tar.gz，windows-x86_64 → note-<v>-windows-x64-setup.exe）
 * 返回问题列表；空数组表示通过。
 */
export function releaseManifestIssues(manifest, version, platformKeys = RELEASE_PLATFORM_KEYS) {
  const issues = [];
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) return ['latest.json 不是合法对象'];
  const declared = String(manifest.version ?? '').trim();
  if (declared !== version) issues.push(`latest.json 的 version=${declared || '缺失'} 与 v${version} 不一致`);
  const platforms =
    manifest.platforms && typeof manifest.platforms === 'object' && !Array.isArray(manifest.platforms)
      ? manifest.platforms
      : {};
  const expectedAsset = {
    [DARWIN_PLATFORM_KEY]: macosAssetNames(version, 'arm64').updater,
    'windows-x86_64': windowsAssetNames(version).updater,
  };
  for (const key of platformKeys) {
    const entry = platforms[key];
    const signature = String(entry?.signature ?? '').trim();
    const url = String(entry?.url ?? '').trim();
    if (!signature) issues.push(`latest.json 缺少 platforms.${key}.signature`);
    if (!url) issues.push(`latest.json 缺少 platforms.${key}.url`);
    else {
      if (!url.includes(`/releases/download/v${version}/`))
        issues.push(`latest.json 的 platforms.${key}.url 不是 v${version}：${url}`);
      const expected = expectedAsset[key];
      if (expected && !url.endsWith(`/${expected}`))
        issues.push(`latest.json 的 platforms.${key}.url 应指向 ${expected}：${url}`);
    }
  }
  return issues;
}

/**
 * 发布前置检查：HEAD 的 CI 运行结论。
 *   run 为 null → 未知（尚未推送 / 没有记录，只告警不拦截）；status 未完成 → 不通过；conclusion=success 才通过。
 * 返回 { ok, known, reason }。
 */
export function evaluateHeadCiResult(run) {
  if (!run) return { ok: false, known: false, reason: '未找到 HEAD 的 CI 运行记录（提交可能尚未推送）' };
  const status = String(run.status ?? '').trim();
  const conclusion = String(run.conclusion ?? '').trim();
  const url = String(run.url ?? '').trim();
  if (status && status !== 'completed')
    return { ok: false, known: true, reason: `CI 仍在运行（${status}）${url ? `：${url}` : ''}` };
  if (conclusion === 'success') return { ok: true, known: true, reason: 'CI 通过' };
  return { ok: false, known: true, reason: `CI 未通过（${conclusion || 'unknown'}）${url ? `：${url}` : ''}` };
}

/**
 * 发布前置检查：同一 HEAD 可能有多条 ci.yml 运行（push / PR / 重跑 / 被并发取消）。
 *   - 任一 success → 通过
 *   - 否则任一未完成 → pending（调用方决定是否等待）
 *   - 否则失败（取最新一条失败 run 的原因与链接）
 *   - 空列表 → known=false（尚未推送 / 无记录）
 */
export function evaluateHeadCiRuns(runs) {
  const list = (Array.isArray(runs) ? runs : []).filter((r) => r && typeof r === 'object');
  if (!list.length)
    return { ok: false, known: false, pending: false, reason: '未找到 HEAD 的 CI 运行记录（提交可能尚未推送）' };
  const success = list.find((r) => String(r.conclusion ?? '') === 'success');
  if (success) return { ok: true, known: true, pending: false, reason: 'CI 通过', url: String(success.url ?? '') };
  const running = list.find((r) => String(r.status ?? '') !== 'completed');
  if (running) {
    const status = String(running.status ?? '').trim();
    const url = String(running.url ?? '').trim();
    return { ok: false, known: true, pending: true, reason: `CI 仍在运行（${status}）${url ? `：${url}` : ''}`, url };
  }
  const failed = list.find((r) => String(r.conclusion ?? '').trim() !== '') ?? list[0];
  const conclusion = String(failed.conclusion ?? '').trim() || 'unknown';
  const url = String(failed.url ?? '').trim();
  return { ok: false, known: true, pending: false, reason: `CI 未通过（${conclusion}）${url ? `：${url}` : ''}`, url };
}

/** publish 阶段一次原子推送分支与 tag（避免两次网络往返与「分支已推、tag 没推」的半成功态） */
export function releasePushArgs(branch, tag) {
  return ['push', '--atomic', 'origin', `HEAD:${branch}`, `refs/tags/${tag}`];
}
