import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { computeBumpPlan } from './release-bump.mjs';
import {
  GH_KEYCHAIN_SERVICES,
  MACOS_ASSET_ARCH,
  RELEASE_PLATFORM_KEYS,
  archiveChangelog,
  buildBilingualReleaseNotes,
  bumpCargoLock,
  bumpCargoToml,
  bumpJsonVersion,
  bumpWorkerTypes,
  compareVersions,
  evaluateHeadCiResult,
  evaluateHeadCiRuns,
  extractVersionNotes,
  localDateStamp,
  androidAssetNames,
  androidVersionCode,
  macosAssetNames,
  manifestNotes,
  missingAllPlatformAssets,
  missingDualPlatformAssets,
  missingReleaseAssets,
  nextVersion,
  normalizeGhToken,
  parseVersion,
  planReleaseSteps,
  releaseAssetList,
  releaseAssetPaths,
  releaseManifestIssues,
  releaseNotesTranslationPath,
  releasePushArgs,
  resolveGhAuth,
  updateReadmeDownload,
  updateReadmeDownloadEn,
  VERSION_TARGETS,
  windowsAssetNames,
} from './release-lib.mjs';

test('nextVersion 按 SemVer 递增并拒绝不高于当前或非法的版本', () => {
  assert.equal(nextVersion('0.1.0', 'patch'), '0.1.1');
  assert.equal(nextVersion('0.1.0', 'minor'), '0.2.0');
  assert.equal(nextVersion('0.1.0', 'major'), '1.0.0');
  assert.equal(nextVersion('0.1.0', '0.3.0'), '0.3.0');
  assert.equal(parseVersion('1.2.3').minor, 2);
  assert.equal(parseVersion('v1.2.3'), null);
  assert.throws(() => nextVersion('0.2.0', '0.2.0'), /必须大于当前版本/);
  assert.throws(() => nextVersion('0.2.0', '0.1.9'), /必须大于当前版本/);
  assert.throws(() => nextVersion('0.2.0', 'next'), /版本参数无效/);
  assert.throws(() => nextVersion('0.2.0', ''), /版本参数无效/);
  assert.equal(compareVersions('0.10.0', '0.9.9'), 1);
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0);
});

test('planReleaseSteps 编排发版阶段：e2e 与 desktop 并发，publish→windows→promote 串行，跳过连带生效', () => {
  const base = planReleaseSteps({});
  assert.deepEqual(base.active, [
    'preflight',
    'bump',
    'verify',
    'e2e',
    'desktop',
    'bundle',
    'commit',
    'publish',
    'windows',
    'android',
    'promote',
    'deploy',
  ]);
  assert.deepEqual(base.parallel, ['e2e', 'desktop']);
  assert.deepEqual(base.impliedSkips, []);
  assert.deepEqual(
    base.groups.map((g) => g.join('+')),
    [
      'preflight',
      'bump',
      'verify',
      'e2e+desktop',
      'bundle',
      'commit',
      'publish',
      'windows',
      'android',
      'promote',
      'deploy',
    ],
  );

  const noE2e = planReleaseSteps({ withE2e: false });
  assert.deepEqual(noE2e.parallel, []);
  assert.deepEqual(
    noE2e.groups.map((g) => g.join('+')),
    [
      'preflight',
      'bump',
      'verify',
      'desktop',
      'bundle',
      'commit',
      'publish',
      'windows',
      'android',
      'promote',
      'deploy',
    ],
  );

  const skipDesktop = planReleaseSteps({ skip: ['desktop'] });
  assert.deepEqual(skipDesktop.parallel, []);
  assert.deepEqual(skipDesktop.active, [
    'preflight',
    'bump',
    'verify',
    'e2e',
    'bundle',
    'commit',
    'publish',
    'windows',
    'android',
    'promote',
    'deploy',
  ]);

  const fromDesktop = planReleaseSteps({ from: 'desktop' });
  assert.deepEqual(fromDesktop.active, [
    'desktop',
    'bundle',
    'commit',
    'publish',
    'windows',
    'android',
    'promote',
    'deploy',
  ]);
  assert.deepEqual(fromDesktop.parallel, []);
  assert.deepEqual(planReleaseSteps({ from: 'publish' }).active, [
    'publish',
    'windows',
    'android',
    'promote',
    'deploy',
  ]);
  assert.deepEqual(planReleaseSteps({ from: 'windows' }).active, ['windows', 'android', 'promote', 'deploy']);
  assert.deepEqual(planReleaseSteps({ from: 'android' }).active, ['android', 'promote', 'deploy']);
  assert.deepEqual(planReleaseSteps({ from: 'verify', skip: ['e2e'] }).active, [
    'verify',
    'desktop',
    'bundle',
    'commit',
    'publish',
    'windows',
    'android',
    'promote',
    'deploy',
  ]);

  const skipPublish = planReleaseSteps({ skip: ['publish'] });
  assert.deepEqual(skipPublish.active, ['preflight', 'bump', 'verify', 'e2e', 'desktop', 'bundle', 'commit', 'deploy']);
  assert.deepEqual(skipPublish.impliedSkips, ['windows', 'android', 'promote']);

  const skipWindows = planReleaseSteps({ skip: ['windows'] });
  assert.deepEqual(skipWindows.active, [
    'preflight',
    'bump',
    'verify',
    'e2e',
    'desktop',
    'bundle',
    'commit',
    'publish',
    'android',
    'deploy',
  ]);
  assert.deepEqual(skipWindows.impliedSkips, ['promote']);

  const skipAndroid = planReleaseSteps({ skip: ['android'] });
  assert.deepEqual(skipAndroid.active, [
    'preflight',
    'bump',
    'verify',
    'e2e',
    'desktop',
    'bundle',
    'commit',
    'publish',
    'windows',
    'deploy',
  ]);
  assert.deepEqual(skipAndroid.impliedSkips, ['promote']);

  const skipBoth = planReleaseSteps({ skip: ['windows', 'promote'] });
  assert.deepEqual(skipBoth.impliedSkips, []);
  assert.ok(!skipBoth.active.includes('windows'));

  assert.throws(() => planReleaseSteps({ skip: ['nope'] }), /未知阶段：nope/);
  assert.throws(() => planReleaseSteps({ from: 'nope' }), /未知 --from 阶段：nope/);
});

test('VERSION_TARGETS 覆盖 Android 三文件，bump 函数作用到 mobile 文件后版本一致', () => {
  for (const rel of [
    'apps/mobile/package.json',
    'apps/mobile/src-tauri/tauri.conf.json',
    'apps/mobile/src-tauri/Cargo.toml',
  ]) {
    assert.ok(VERSION_TARGETS.includes(rel), `VERSION_TARGETS 缺少 ${rel}`);
  }
  const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
  const pkg = bumpJsonVersion(read('apps/mobile/package.json'), '9.9.9');
  assert.equal(JSON.parse(pkg).version, '9.9.9');
  const conf = bumpJsonVersion(read('apps/mobile/src-tauri/tauri.conf.json'), '9.9.9');
  assert.equal(JSON.parse(conf).version, '9.9.9');
  assert.equal(JSON.parse(conf).identifier, 'com.note.mobile');
  const toml = bumpCargoToml(read('apps/mobile/src-tauri/Cargo.toml'), '9.9.9');
  assert.match(toml, /^version = "9\.9\.9"$/m);
  const lock = bumpCargoLock(read('apps/mobile/src-tauri/Cargo.lock'), 'note-mobile', '9.9.9');
  assert.match(lock, /name = "note-mobile"\nversion = "9\.9\.9"/);
});

test('bumpJsonVersion 只改 version 并保持两空格缩进与末尾换行', () => {
  const src = '{\n  "name": "note",\n  "version": "0.1.0",\n  "nested": {\n    "version": "9.9.9"\n  }\n}\n';
  const next = bumpJsonVersion(src, '0.2.0');
  assert.match(next, /"version": "0\.2\.0"/);
  assert.match(next, /"version": "9\.9\.9"/);
  assert.ok(next.endsWith('}\n'));
  assert.equal(JSON.parse(next).name, 'note');
});

test('bumpWorkerTypes 只改 APP_VERSION 不动 PROTOCOL', () => {
  const src = "export const APP_VERSION = '0.1.0';\nexport const PROTOCOL = 2;\n";
  const next = bumpWorkerTypes(src, '0.2.0');
  assert.match(next, /APP_VERSION = '0\.2\.0'/);
  assert.match(next, /PROTOCOL = 2/);
  assert.throws(() => bumpWorkerTypes('export const PROTOCOL = 2;', '0.2.0'), /APP_VERSION/);
});

test('bumpCargoToml 只改 [package] 段的 version 不误改依赖', () => {
  const src =
    '[package]\nname = "note-desktop"\nversion = "0.1.0"\nedition = "2021"\n\n[dependencies]\ntauri = { version = "2", features = [] }\n';
  const next = bumpCargoToml(src, '0.2.0');
  assert.match(next, /\[package\][\s\S]*version = "0\.2\.0"/);
  assert.match(next, /tauri = \{ version = "2"/);
  assert.throws(() => bumpCargoToml('[dependencies]\nserde = "1"\n', '0.2.0'), /\[package\]/);
});

test('bumpCargoLock 只改目标 crate 的 version，找不到时原样返回', () => {
  const src =
    '[[package]]\nname = "note-desktop"\nversion = "0.1.0"\n\n[[package]]\nname = "serde"\nversion = "1.0.0"\n';
  const next = bumpCargoLock(src, 'note-desktop', '0.2.0');
  assert.match(next, /name = "note-desktop"\nversion = "0\.2\.0"/);
  assert.match(next, /name = "serde"\nversion = "1\.0\.0"/);
  assert.equal(bumpCargoLock(src, 'missing-crate', '0.2.0'), src);
});

test('archiveChangelog 把 Unreleased 正文归档为新版本段并保留空 Unreleased', () => {
  const src = [
    '# Changelog',
    '',
    '## [Unreleased]',
    '',
    '### Added',
    '',
    '- 条目一',
    '- 条目二',
    '',
    '## [0.1.0] - 2026-12-20',
    '',
    '### Added',
    '',
    '- 旧条目',
    '',
  ].join('\n');
  const { content, notes, entries } = archiveChangelog(src, '0.2.0', '2026-12-21');
  assert.equal(entries, 2);
  assert.equal(notes, '### Added\n\n- 条目一\n- 条目二');
  assert.match(
    content,
    /^# Changelog\n\n## \[Unreleased\]\n\n## \[0\.2\.0\] - 2026-12-21\n\n### Added\n\n- 条目一\n- 条目二\n\n## \[0\.1\.0\] - 2026-12-20/,
  );
  assert.equal(extractVersionNotes(content, '0.2.0'), '### Added\n\n- 条目一\n- 条目二');
  assert.equal(extractVersionNotes(content, '0.1.0'), '### Added\n\n- 旧条目');
  assert.equal(extractVersionNotes(content, '9.9.9'), null);
  assert.equal(manifestNotes(content, '0.2.0'), '### Added\n\n- 条目一\n- 条目二');
  assert.equal(manifestNotes(content, '9.9.9'), 'Note v9.9.9');
  assert.equal(manifestNotes('# Changelog\n\n## [0.3.0] - 2026-12-22\n', '0.3.0'), 'Note v0.3.0');
});

test('archiveChangelog 忽略引用中反引号提到的 ## [Unreleased]，只归档真正的标题段', () => {
  const src = [
    '# Changelog',
    '',
    '> 写作规则：`## [Unreleased]` 只写用户可感知的变化。',
    '',
    '## [Unreleased]',
    '',
    '### Added',
    '',
    '- 条目一',
    '',
    '## [0.1.0] - 2026-12-20',
    '',
    '- 旧条目',
    '',
  ].join('\n');
  const { content, entries } = archiveChangelog(src, '0.2.0', '2026-12-21');
  assert.equal(entries, 1);
  assert.match(
    content,
    /^# Changelog\n\n> 写作规则：`## \[Unreleased\]` 只写用户可感知的变化。\n\n## \[Unreleased\]\n\n## \[0\.2\.0\] - 2026-12-21\n\n### Added\n\n- 条目一\n\n## \[0\.1\.0\]/,
  );
});

test('archiveChangelog 拒绝空 Unreleased、缺少段与已存在的版本段', () => {
  assert.throws(
    () => archiveChangelog('# Changelog\n\n## [Unreleased]\n\n## [0.1.0] - 2026-12-20\n', '0.2.0', '2026-12-21'),
    /为空/,
  );
  assert.throws(
    () => archiveChangelog('# Changelog\n\n## [0.1.0] - 2026-12-20\n\n- x\n', '0.2.0', '2026-12-21'),
    /Unreleased/,
  );
  assert.throws(
    () => archiveChangelog('## [Unreleased]\n\n- x\n\n## [0.2.0] - 2026-12-20\n\n- y\n', '0.2.0', '2026-12-21'),
    /已存在/,
  );
});

test('updateReadmeDownload 重写下载段的版本号、链接与规范化资产文件名', () => {
  const src = '# note\n\n## 当前状态\n\nx\n\n## 下载安装（v0.1.0）\n\n- 旧链接 v0.1.0\n\n## 快速开始\n\n正文\n';
  const next = updateReadmeDownload(src, '0.2.0');
  assert.match(next, /## 下载安装（v0\.2\.0）/);
  assert.match(next, /releases\/tag\/v0\.2\.0/);
  assert.match(next, /note-0\.2\.0-macos-arm64\.dmg/);
  assert.match(next, /note-0\.2\.0-macos-arm64\.dmg\.sha256/);
  assert.match(next, /note-0\.2\.0-windows-x64-setup\.exe/);
  assert.match(next, /note-0\.2\.0-windows-x64-setup\.exe\.sha256/);
  assert.match(next, /SmartScreen/);
  assert.ok(!next.includes('v0.1.0'));
  assert.match(next, /## 快速开始\n\n正文/);
});

test('updateReadmeDownload 缺少下载段时插入到快速开始之前', () => {
  const src = '# note\n\n## 快速开始\n\n正文\n';
  const next = updateReadmeDownload(src, '0.2.0');
  assert.ok(next.indexOf('## 下载安装（v0.2.0）') < next.indexOf('## 快速开始'));
  assert.match(next, /## 快速开始\n\n正文/);
  assert.throws(() => updateReadmeDownload('# note\n\n正文\n', '0.2.0'), /快速开始/);
});

test('updateReadmeDownload 支持当前紧凑版 README（首屏下载链接 + 开始使用下的三级标题）', () => {
  const src = [
    '# note',
    '',
    '<p align="center">',
    '  <a href="https://github.com/iamnowhere001/note/releases/tag/v0.1.1"><strong>下载 macOS 版 v0.1.1</strong></a>',
    '</p>',
    '',
    '## 开始使用',
    '',
    '### 在线体验（Web 版）',
    '',
    '**入口**',
    '',
    '### 下载安装（macOS · v0.1.1）',
    '',
    '适用于 Apple Silicon：',
    '',
    '1. 从 [Releases · v0.1.1](https://github.com/iamnowhere001/note/releases/tag/v0.1.1) 下载 `Note_0.1.1_aarch64.dmg` 和 `SHA256SUMS.txt`，校验后把 `Note.app` 拖进「应用程序」。',
    '2. 安装包为 ad-hoc 签名、未公证。首次打开若被 Gatekeeper 拦截：右键「打开」，或在「系统设置 → 隐私与安全性」点「仍要打开」；也可以执行 `xattr -dr com.apple.quarantine /Applications/Note.app`。',
    '',
    '完整变更见 [`CHANGELOG.md`](CHANGELOG.md)。',
    '',
    '## 自部署与多设备同步（BYOC）',
    '',
  ].join('\n');
  const next = updateReadmeDownload(src, '0.2.0');
  assert.match(next, /### 下载安装（macOS \/ Windows \/ Android · v0\.2\.0）/);
  assert.match(next, /releases\/tag\/v0\.2\.0\) 下载/);
  assert.match(next, /`note-0\.2\.0-macos-arm64\.dmg`/);
  assert.match(next, /`note-0\.2\.0-windows-x64-setup\.exe`/);
  assert.match(next, /`note-0\.2\.0-windows-x64-setup\.exe\.sha256`/);
  assert.match(next, /`Note_0\.2\.0_arm64-v8a\.apk`/);
  assert.match(next, /`SHA256SUMS\.txt`/);
  assert.match(next, /纯净模式/);
  assert.match(next, /SmartScreen/);
  assert.match(
    next,
    /<a href="https:\/\/github\.com\/iamnowhere001\/note\/releases\/tag\/v0\.2\.0"><strong>下载 macOS 版 v0\.2\.0<\/strong><\/a>/,
  );
  assert.ok(!next.includes('v0.1.1'));
  assert.ok(!next.includes('Note_0.1.1'));
  assert.match(next, /完整变更见 \[`CHANGELOG\.md`\]\(CHANGELOG\.md\)。/);
  assert.match(next, /## 自部署与多设备同步（BYOC）/);
  assert.match(next, /### 在线体验（Web 版）/);
});

test('当前 README 的下载入口可被发版脚本重写且保留官网入口与正文', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const next = updateReadmeDownload(readme, '9.9.9');
  assert.match(next, /^### 下载安装（macOS \/ Windows \/ Android · v9\.9\.9）$/m);
  assert.match(next, /releases\/tag\/v9\.9\.9"><strong>下载桌面端 v9\.9\.9<\/strong><\/a>/);
  assert.match(next, /`note-9\.9\.9-macos-arm64\.dmg`/);
  assert.match(next, /`note-9\.9\.9-macos-arm64\.dmg\.sha256`/);
  assert.match(next, /`note-9\.9\.9-windows-x64-setup\.exe`/);
  assert.match(next, /`note-9\.9\.9-windows-x64-setup\.exe\.sha256`/);
  assert.match(next, /`Note_9\.9\.9_arm64-v8a\.apk`/);
  assert.match(next, /`SHA256SUMS\.txt`/);
  assert.match(next, /HyperOS/);
  assert.ok(!next.includes('v0.2.2'));
  assert.ok(!next.includes('Note_0.2.2'));
  assert.match(next, /note-site-13x\.pages\.dev/);
  assert.match(next, /## 一张纸的五个时刻/);
  assert.match(next, /## 开始使用\n\n### 官网/);
});

test('updateReadmeDownloadEn 重写英文 README 的下载段并将当前 README_EN 全量替换', () => {
  const readme = readFileSync(new URL('../README_EN.md', import.meta.url), 'utf8');
  const next = updateReadmeDownloadEn(readme, '9.9.9');
  assert.match(next, /^### Download \(macOS \/ Windows \/ Android · v9\.9\.9\)$/m);
  assert.match(next, /releases\/tag\/v9\.9\.9"><strong>Download for desktop v9\.9\.9<\/strong><\/a>/);
  assert.match(next, /`note-9\.9\.9-macos-arm64\.dmg`/);
  assert.match(next, /`note-9\.9\.9-macos-arm64\.dmg\.sha256`/);
  assert.match(next, /`note-9\.9\.9-windows-x64-setup\.exe`/);
  assert.match(next, /`note-9\.9\.9-windows-x64-setup\.exe\.sha256`/);
  assert.match(next, /`Note_9\.9\.9_arm64-v8a\.apk`/);
  assert.match(next, /HyperOS/);
  assert.match(next, /SmartScreen/);
  assert.ok(!next.includes('v0.2.2'));
  assert.ok(!next.includes('Note_0.2.2'));
  assert.match(next, /## Local development/);
  assert.match(next, /Full changelog/);
});

test('macosAssetNames / windowsAssetNames 生成 note-<版本>-<平台>-<架构> 规范资产名', () => {
  const mac = macosAssetNames('0.2.0', 'aarch64');
  assert.equal(mac.dmg, 'note-0.2.0-macos-arm64.dmg');
  assert.equal(mac.dmgSha256, 'note-0.2.0-macos-arm64.dmg.sha256');
  assert.equal(mac.updater, 'note-0.2.0-macos-arm64.app.tar.gz');
  assert.equal(mac.updaterSha256, 'note-0.2.0-macos-arm64.app.tar.gz.sha256');
  assert.equal(mac.updaterSig, 'note-0.2.0-macos-arm64.app.tar.gz.sig');
  assert.equal(macosAssetNames('0.2.0', 'x64').dmg, 'note-0.2.0-macos-x86_64.dmg');
  const win = windowsAssetNames('0.2.0');
  assert.equal(win.installer, 'note-0.2.0-windows-x64-setup.exe');
  assert.equal(win.updater, 'note-0.2.0-windows-x64-setup.exe');
  assert.equal(win.signature, 'note-0.2.0-windows-x64-setup.exe.sig');
  assert.equal(win.sha256, 'note-0.2.0-windows-x64-setup.exe.sha256');
});

test('releaseAssetPaths 列出 macOS 规范名六项产物（含校验与签名）', () => {
  const assets = releaseAssetPaths('0.2.0', 'arm64');
  assert.deepEqual(assets, [
    'target/release/bundle/release-assets/note-0.2.0-macos-arm64.dmg',
    'target/release/bundle/release-assets/note-0.2.0-macos-arm64.dmg.sha256',
    'target/release/bundle/release-assets/note-0.2.0-macos-arm64.app.tar.gz',
    'target/release/bundle/release-assets/note-0.2.0-macos-arm64.app.tar.gz.sha256',
    'target/release/bundle/release-assets/note-0.2.0-macos-arm64.app.tar.gz.sig',
    'target/release/bundle/release-assets/latest.json',
  ]);
});

test('buildBilingualReleaseNotes 组合中文（CHANGELOG 条目）与英文两段说明', () => {
  const zh = '### Added\n\n- **三栏布局**：在桌面端设置里选择三栏。\n- **图片**：修复多图粘贴卡住。\n';
  const en =
    '- **Three columns** Choose Three columns in desktop settings.\n- **Images** Fix pasted images getting stuck.\n';
  const built = buildBilingualReleaseNotes({ zhSection: zh, enSource: en });
  assert.equal(built.ok, true);
  assert.equal(built.zhCount, 2);
  assert.equal(built.enCount, 2);
  assert.equal(
    built.content,
    '## 中文\n\n- **三栏布局** 在桌面端设置里选择三栏。\n- **图片** 修复多图粘贴卡住。\n\n## English\n\n- **Three columns** Choose Three columns in desktop settings.\n- **Images** Fix pasted images getting stuck.\n',
  );
  assert.equal(releaseNotesTranslationPath('0.3.0'), 'release-notes/v0.3.0.en.md');
});

test('buildBilingualReleaseNotes 拒绝条数不一致、缺条目或非列表行', () => {
  const zh = '- **主题**：说明\n';
  const mismatch = buildBilingualReleaseNotes({ zhSection: zh, enSource: '- **Topic** One.\n- **Extra** Two.\n' });
  assert.equal(mismatch.ok, false);
  assert.match(mismatch.issues.join('|'), /不一致/);
  const stray = buildBilingualReleaseNotes({ zhSection: zh, enSource: 'Topic without dash\n- **Topic** One.\n' });
  assert.equal(stray.ok, false);
  assert.match(stray.issues.join('|'), /第 1 行不是列表项/);
  const empty = buildBilingualReleaseNotes({ zhSection: '### Added\n', enSource: '' });
  assert.equal(empty.ok, false);
  assert.ok(empty.issues.some((i) => i.includes('中文')));
  assert.ok(empty.issues.some((i) => i.includes('英文')));
});

test('localDateStamp 按本地日期输出，不随 UTC 跨日', () => {
  assert.equal(localDateStamp(new Date(2026, 0, 2, 0, 30)), '2026-01-02');
  assert.equal(localDateStamp(new Date(2026, 11, 22, 23, 59)), '2026-12-22');
});

test('resolveGhAuth 依次使用环境变量、gh 登录与 macOS 钥匙串', () => {
  const token = `gho_${'a'.repeat(36)}`;
  assert.equal(resolveGhAuth({ env: { GH_TOKEN: token }, ghStatusOk: () => false }).source, 'env');
  assert.equal(resolveGhAuth({ env: {}, ghStatusOk: () => true }).source, 'gh');
  const keychain = resolveGhAuth({
    env: {},
    platform: 'darwin',
    ghStatusOk: () => false,
    keychainLookup: (s) => (s === GH_KEYCHAIN_SERVICES[0] ? token : null),
  });
  assert.equal(keychain.ok, true);
  assert.equal(keychain.source, 'keychain');
  assert.equal(keychain.service, GH_KEYCHAIN_SERVICES[0]);
  assert.equal(keychain.env.GH_TOKEN, token);
  assert.equal(resolveGhAuth({ env: {}, platform: 'darwin', keychainLookup: () => '  not a token  ' }).ok, false);
  assert.equal(resolveGhAuth({ env: {}, platform: 'linux', keychainLookup: () => token }).ok, false);
  assert.equal(normalizeGhToken(`line1\n${token}`), null);
});

test('missingReleaseAssets 找出未上传到 Release 的产物名', () => {
  const expected = releaseAssetPaths('0.2.0', 'arm64');
  const names = expected.map((p) => p.split('/').pop());
  assert.deepEqual(missingReleaseAssets(expected, names), []);
  assert.deepEqual(
    missingReleaseAssets(
      expected,
      names.filter((n) => n !== 'latest.json'),
    ),
    ['latest.json'],
  );
});

test('missingDualPlatformAssets 核对 macOS 6 项与 Windows 3 项独占产物', () => {
  const V = '0.2.2';
  const names = [
    `note-${V}-macos-arm64.dmg`,
    `note-${V}-macos-arm64.dmg.sha256`,
    `note-${V}-macos-arm64.app.tar.gz`,
    `note-${V}-macos-arm64.app.tar.gz.sha256`,
    `note-${V}-macos-arm64.app.tar.gz.sig`,
    'latest.json',
    `note-${V}-windows-x64-setup.exe`,
    `note-${V}-windows-x64-setup.exe.sig`,
    `note-${V}-windows-x64-setup.exe.sha256`,
  ];
  assert.deepEqual(missingDualPlatformAssets(V, names, 'arm64'), []);
  assert.deepEqual(missingDualPlatformAssets(V, names.slice(0, 6), 'arm64'), [
    `note-${V}-windows-x64-setup.exe`,
    `note-${V}-windows-x64-setup.exe.sig`,
    `note-${V}-windows-x64-setup.exe.sha256`,
  ]);
  const noWinSig = names.filter((n) => !n.endsWith('.exe.sig'));
  assert.deepEqual(missingDualPlatformAssets(V, noWinSig, 'arm64'), [`note-${V}-windows-x64-setup.exe.sig`]);
  const legacyZipSig = noWinSig.concat(`note-${V}-windows-x64-setup.nsis.zip.sig`);
  assert.deepEqual(missingDualPlatformAssets(V, legacyZipSig, 'arm64'), []);
  const wrongVersion = names.map((n) => n.replaceAll(V, '0.2.1'));
  const missing = missingDualPlatformAssets(V, wrongVersion, 'arm64');
  assert.ok(missing.includes(`note-${V}-macos-arm64.dmg`));
  assert.ok(missing.includes(`note-${V}-windows-x64-setup.exe`));
});

test('androidVersionCode / androidAssetNames 与三平台资产清单（11 项）', () => {
  assert.equal(androidVersionCode('0.2.3'), 2003);
  assert.equal(androidVersionCode('1.2.3'), 1002003);
  assert.throws(() => androidVersionCode('0.2.1000'), /minor \/ patch < 1000/);
  assert.deepEqual(androidAssetNames('0.2.3'), { apk: 'Note_0.2.3_arm64-v8a.apk', sha256: 'SHA256SUMS.txt' });

  const list = releaseAssetList('0.2.3');
  assert.equal(list.length, 11);
  assert.ok(list.includes('Note_0.2.3_arm64-v8a.apk'));
  assert.ok(list.includes('SHA256SUMS.txt'));
  assert.ok(list.includes('latest.json'));

  const V = '0.2.3';
  const full = [
    `note-${V}-macos-arm64.dmg`,
    `note-${V}-macos-arm64.dmg.sha256`,
    `note-${V}-macos-arm64.app.tar.gz`,
    `note-${V}-macos-arm64.app.tar.gz.sha256`,
    `note-${V}-macos-arm64.app.tar.gz.sig`,
    'latest.json',
    `note-${V}-windows-x64-setup.exe`,
    `note-${V}-windows-x64-setup.exe.sig`,
    `note-${V}-windows-x64-setup.exe.sha256`,
    `Note_${V}_arm64-v8a.apk`,
    'SHA256SUMS.txt',
  ];
  assert.deepEqual(missingAllPlatformAssets(V, full, 'arm64'), []);
  // 只剩双平台资产时：三平台核对应报缺 Android 2 项，双平台核对仍通过
  assert.deepEqual(missingDualPlatformAssets(V, full.slice(0, 9), 'arm64'), []);
  assert.deepEqual(missingAllPlatformAssets(V, full.slice(0, 9), 'arm64'), [
    `Note_${V}_arm64-v8a.apk`,
    'SHA256SUMS.txt',
  ]);
  assert.deepEqual(
    missingAllPlatformAssets(
      V,
      full.filter((n) => n !== `Note_${V}_arm64-v8a.apk`),
      'arm64',
    ),
    [`Note_${V}_arm64-v8a.apk`],
  );
});

test('releaseManifestIssues 校验 latest.json 的版本、双平台条目与规范更新包名', () => {
  assert.deepEqual(RELEASE_PLATFORM_KEYS, ['darwin-aarch64', 'windows-x86_64']);
  const ok = {
    version: '0.2.2',
    platforms: {
      'darwin-aarch64': {
        signature: 'sig-mac',
        url: 'https://github.com/iamnowhere001/note/releases/download/v0.2.2/note-0.2.2-macos-arm64.app.tar.gz',
      },
      'windows-x86_64': {
        signature: 'sig-win',
        url: 'https://github.com/iamnowhere001/note/releases/download/v0.2.2/note-0.2.2-windows-x64-setup.exe',
      },
    },
  };
  assert.deepEqual(releaseManifestIssues(ok, '0.2.2'), []);
  assert.match(releaseManifestIssues(ok, '0.2.3').join('|'), /version=0\.2\.2 与 v0\.2\.3 不一致/);
  const macOnly = { version: '0.2.2', platforms: { 'darwin-aarch64': ok.platforms['darwin-aarch64'] } };
  const issues = releaseManifestIssues(macOnly, '0.2.2');
  assert.ok(issues.some((i) => i.includes('windows-x86_64.signature')));
  assert.ok(issues.some((i) => i.includes('windows-x86_64.url')));
  const staleUrl = structuredClone(ok);
  staleUrl.platforms['windows-x86_64'].url = staleUrl.platforms['windows-x86_64'].url.replace('v0.2.2', 'v0.2.1');
  assert.ok(releaseManifestIssues(staleUrl, '0.2.2').some((i) => i.includes('不是 v0.2.2')));
  const legacyName = structuredClone(ok);
  legacyName.platforms['darwin-aarch64'].url =
    'https://github.com/iamnowhere001/note/releases/download/v0.2.2/Note.app.tar.gz';
  assert.ok(releaseManifestIssues(legacyName, '0.2.2').some((i) => i.includes('note-0.2.2-macos-arm64.app.tar.gz')));
  assert.deepEqual(releaseManifestIssues(null, '0.2.2'), ['latest.json 不是合法对象']);
});

test('evaluateHeadCiResult 区分未知、进行中、成功与失败', () => {
  assert.deepEqual(evaluateHeadCiResult(null).known, false);
  assert.equal(evaluateHeadCiResult(null).ok, false);
  const running = { status: 'in_progress', conclusion: '', url: 'https://example.test/run/1' };
  const r = evaluateHeadCiResult(running);
  assert.equal(r.ok, false);
  assert.equal(r.known, true);
  assert.match(r.reason, /仍在运行/);
  assert.equal(evaluateHeadCiResult({ status: 'completed', conclusion: 'success' }).ok, true);
  const failed = evaluateHeadCiResult({
    status: 'completed',
    conclusion: 'failure',
    url: 'https://example.test/run/2',
  });
  assert.equal(failed.ok, false);
  assert.equal(failed.known, true);
  assert.match(failed.reason, /failure/);
  assert.equal(evaluateHeadCiResult({ status: 'completed', conclusion: '' }).ok, false);
});

test('发布资产默认按 arm64 生成与核对，不受运行机器架构（process.arch）影响', () => {
  assert.equal(MACOS_ASSET_ARCH, 'arm64');
  const libUrl = new URL('./release-lib.mjs', import.meta.url).href;
  const probe = `
    Object.defineProperty(process, 'arch', { value: 'x64' });
    const m = await import(${JSON.stringify(libUrl)});
    const names = [
      'note-0.2.0-macos-arm64.dmg',
      'note-0.2.0-macos-arm64.dmg.sha256',
      'note-0.2.0-macos-arm64.app.tar.gz',
      'note-0.2.0-macos-arm64.app.tar.gz.sha256',
      'note-0.2.0-macos-arm64.app.tar.gz.sig',
      'latest.json',
      'note-0.2.0-windows-x64-setup.exe',
      'note-0.2.0-windows-x64-setup.exe.sig',
      'note-0.2.0-windows-x64-setup.exe.sha256',
    ];
    console.log(JSON.stringify({
      arch: process.arch,
      dmg: m.macosAssetNames('0.2.0').dmg,
      list: m.releaseAssetList('0.2.0'),
      paths: m.releaseAssetPaths('0.2.0'),
      missing: m.missingDualPlatformAssets('0.2.0', names),
    }));
  `;
  const res = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
  const out = JSON.parse(res.stdout);
  assert.equal(out.arch, 'x64');
  assert.equal(out.dmg, 'note-0.2.0-macos-arm64.dmg');
  assert.ok(out.list.includes('note-0.2.0-macos-arm64.dmg'));
  assert.ok(!out.list.some((n) => n.includes('x86_64')));
  assert.ok(out.paths.filter((p) => !p.endsWith('/latest.json')).every((p) => p.includes('note-0.2.0-macos-arm64')));
  assert.ok(out.paths.some((p) => p.endsWith('/latest.json')));
  assert.deepEqual(out.missing, []);
});

test('evaluateHeadCiRuns 汇总同一 HEAD 的多次 CI 运行：任一成功即通过，进行中等待，否则失败', () => {
  const running = { status: 'in_progress', conclusion: '', url: 'https://example.test/run/3' };
  const failed = { status: 'completed', conclusion: 'failure', url: 'https://example.test/run/2' };
  const ok = { status: 'completed', conclusion: 'success', url: 'https://example.test/run/1' };
  assert.equal(evaluateHeadCiRuns([failed, ok]).ok, true);
  const wait = evaluateHeadCiRuns([failed, running]);
  assert.equal(wait.ok, false);
  assert.equal(wait.pending, true);
  assert.match(wait.reason, /仍在运行/);
  const bad = evaluateHeadCiRuns([failed]);
  assert.equal(bad.ok, false);
  assert.equal(bad.pending, false);
  assert.match(bad.reason, /failure/);
  const empty = evaluateHeadCiRuns([]);
  assert.equal(empty.ok, false);
  assert.equal(empty.known, false);
});

test('releasePushArgs 一次原子推送分支与 tag', () => {
  assert.deepEqual(releasePushArgs('main', 'v0.3.0'), ['push', '--atomic', 'origin', 'HEAD:main', 'refs/tags/v0.3.0']);
});

test('stageMacosAssets 按规范名暂存 dmg / 更新包 / 签名与 .sha256，并把 latest.json 复制进暂存目录', async () => {
  const { mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { createHash } = await import('node:crypto');
  const { stageMacosAssets, copyManifestToStage } = await import('./release-stage.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'note-stage-test-'));
  try {
    const bundleDir = join(dir, 'bundle');
    const dmgDir = join(bundleDir, 'dmg');
    const macosDir = join(bundleDir, 'macos');
    mkdirSync(dmgDir, { recursive: true });
    mkdirSync(macosDir, { recursive: true });
    writeFileSync(join(dmgDir, 'Note_0.2.0_aarch64.dmg'), 'fake-dmg');
    writeFileSync(join(macosDir, 'Note.app.tar.gz'), 'fake-updater');
    writeFileSync(join(macosDir, 'Note.app.tar.gz.sig'), 'sig-text\n');
    const manifestPath = join(bundleDir, 'latest.json');
    writeFileSync(manifestPath, '{"version":"0.2.0"}\n');
    const staged = stageMacosAssets({
      bundleDir,
      dmgDir,
      macosDir,
      version: '0.2.0',
      arch: 'arm64',
      dmgFile: 'Note_0.2.0_aarch64.dmg',
      tarball: 'Note.app.tar.gz',
      sigFile: 'Note.app.tar.gz.sig',
    });
    copyManifestToStage({ stageDir: staged.stageDir, manifestPath, names: staged.names });
    const stageDir = join(bundleDir, 'release-assets');
    assert.deepEqual(readdirSync(stageDir).sort(), [
      'latest.json',
      'note-0.2.0-macos-arm64.app.tar.gz',
      'note-0.2.0-macos-arm64.app.tar.gz.sha256',
      'note-0.2.0-macos-arm64.app.tar.gz.sig',
      'note-0.2.0-macos-arm64.dmg',
      'note-0.2.0-macos-arm64.dmg.sha256',
    ]);
    assert.equal(readFileSync(join(stageDir, 'note-0.2.0-macos-arm64.dmg'), 'utf8'), 'fake-dmg');
    assert.equal(readFileSync(join(stageDir, 'note-0.2.0-macos-arm64.app.tar.gz.sig'), 'utf8'), 'sig-text\n');
    const sha = (text) => createHash('sha256').update(text).digest('hex');
    assert.equal(
      readFileSync(join(stageDir, 'note-0.2.0-macos-arm64.dmg.sha256'), 'utf8'),
      `${sha('fake-dmg')}  note-0.2.0-macos-arm64.dmg\n`,
    );
    assert.equal(
      readFileSync(join(stageDir, 'note-0.2.0-macos-arm64.app.tar.gz.sha256'), 'utf8'),
      `${sha('fake-updater')}  note-0.2.0-macos-arm64.app.tar.gz\n`,
    );
    assert.deepEqual(
      releaseAssetPaths('0.2.0', 'arm64')
        .map((p) => p.split('/').pop())
        .sort(),
      readdirSync(stageDir).sort(),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('resolveReleaseNotes：缺英文文件或条数不一致时给出问题，齐全时产出双语正文', async () => {
  const { mkdtempSync, mkdirSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { resolveReleaseNotes } = await import('./release-notes.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'note-notes-test-'));
  try {
    writeFileSync(
      join(dir, 'CHANGELOG.md'),
      '# CHANGELOG\n\n## [0.3.0] - 2026-12-28\n\n### Added\n\n- **主题一**：说明一。\n- **主题二**：说明二。\n',
    );
    const missing = resolveReleaseNotes({ root: dir, version: '0.3.0' });
    assert.equal(missing.ok, false);
    assert.match(missing.issues.join('|'), /release-notes\/v0\.3\.0\.en\.md/);
    mkdirSync(join(dir, 'release-notes'));
    writeFileSync(join(dir, 'release-notes/v0.3.0.en.md'), '- **Topic one** First note.\n');
    const mismatch = resolveReleaseNotes({ root: dir, version: '0.3.0' });
    assert.equal(mismatch.ok, false);
    assert.match(mismatch.issues.join('|'), /不一致/);
    writeFileSync(
      join(dir, 'release-notes/v0.3.0.en.md'),
      '- **Topic one** First note.\n- **Topic two** Second note.\n',
    );
    const ok = resolveReleaseNotes({ root: dir, version: '0.3.0' });
    assert.equal(ok.ok, true);
    assert.equal(ok.zhCount, 2);
    assert.match(
      ok.content,
      /^## 中文\n\n- \*\*主题一\*\* 说明一。\n- \*\*主题二\*\* 说明二。\n\n## English\n\n- \*\*Topic one\*\* First note\./,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('computeBumpPlan 同步八处版本号（含 Android 三文件与 note-mobile Cargo.lock）并归档 CHANGELOG', () => {
  const root = mkdtempSync(join(tmpdir(), 'note-bump-plan-'));
  const write = (rel, content) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), content);
  };
  try {
    const json = (name, extra = {}) => JSON.stringify({ name, version: '0.2.3', ...extra }, null, 2) + '\n';
    write('package.json', json('note'));
    write('apps/desktop/package.json', json('@note/desktop'));
    write('apps/desktop/src-tauri/tauri.conf.json', json('note', { identifier: 'com.note.desktop' }));
    write('apps/desktop/src-tauri/Cargo.toml', '[package]\nname = "note-desktop"\nversion = "0.2.3"\n');
    write('apps/mobile/package.json', json('@note/mobile'));
    write('apps/mobile/src-tauri/tauri.conf.json', json('note', { identifier: 'com.note.mobile' }));
    write('apps/mobile/src-tauri/Cargo.toml', '[package]\nname = "note-mobile"\nversion = "0.2.3"\n');
    write('apps/worker/src/types.ts', "export const APP_VERSION = '0.2.3';\n");
    write('apps/desktop/src-tauri/Cargo.lock', '[[package]]\nname = "note-desktop"\nversion = "0.2.3"\n');
    write('apps/mobile/src-tauri/Cargo.lock', '[[package]]\nname = "note-mobile"\nversion = "0.2.3"\n');
    write('CHANGELOG.md', '# Changelog\n\n## [Unreleased]\n\n- 新功能\n');
    write('README.md', '# note\n\n## 快速开始\n\n正文\n');
    const plan = computeBumpPlan({ root, version: '0.3.0', today: '2027-01-01' });
    assert.equal(JSON.parse(plan.files['apps/mobile/package.json']).version, '0.3.0');
    assert.equal(JSON.parse(plan.files['apps/mobile/src-tauri/tauri.conf.json']).version, '0.3.0');
    assert.match(plan.files['apps/mobile/src-tauri/Cargo.toml'], /^version = "0\.3\.0"$/m);
    assert.match(plan.files['apps/mobile/src-tauri/Cargo.lock'], /name = "note-mobile"\nversion = "0\.3\.0"/);
    assert.match(plan.files['apps/desktop/src-tauri/Cargo.lock'], /name = "note-desktop"\nversion = "0\.3\.0"/);
    assert.match(plan.files['CHANGELOG.md'], /## \[0\.3\.0\] - 2027-01-01/);
    assert.match(plan.files['README.md'], /note-0\.3\.0-macos-arm64\.dmg/);
    assert.match(plan.files['README.md'], /Note_0\.3\.0_arm64-v8a\.apk/);
    assert.equal(plan.entries, 1);
    assert.equal(plan.files['README_EN.md'], undefined);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
