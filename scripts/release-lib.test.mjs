import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  GH_KEYCHAIN_SERVICES,
  RELEASE_PLATFORM_KEYS,
  archiveChangelog,
  bumpCargoLock,
  bumpCargoToml,
  bumpJsonVersion,
  bumpWorkerTypes,
  compareVersions,
  evaluateHeadCiResult,
  extractVersionNotes,
  localDateStamp,
  manifestNotes,
  missingDualPlatformAssets,
  missingReleaseAssets,
  nextVersion,
  normalizeGhToken,
  parseVersion,
  planReleaseSteps,
  releaseAssetPaths,
  releaseManifestIssues,
  resolveGhAuth,
  updateReadmeDownload,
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
    'promote',
    'deploy',
  ]);
  assert.deepEqual(base.parallel, ['e2e', 'desktop']);
  assert.deepEqual(base.impliedSkips, []);
  assert.deepEqual(
    base.groups.map((g) => g.join('+')),
    ['preflight', 'bump', 'verify', 'e2e+desktop', 'bundle', 'commit', 'publish', 'windows', 'promote', 'deploy'],
  );

  const noE2e = planReleaseSteps({ withE2e: false });
  assert.deepEqual(noE2e.parallel, []);
  assert.deepEqual(
    noE2e.groups.map((g) => g.join('+')),
    ['preflight', 'bump', 'verify', 'desktop', 'bundle', 'commit', 'publish', 'windows', 'promote', 'deploy'],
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
    'promote',
    'deploy',
  ]);

  const fromDesktop = planReleaseSteps({ from: 'desktop' });
  assert.deepEqual(fromDesktop.active, ['desktop', 'bundle', 'commit', 'publish', 'windows', 'promote', 'deploy']);
  assert.deepEqual(fromDesktop.parallel, []);
  assert.deepEqual(planReleaseSteps({ from: 'publish' }).active, ['publish', 'windows', 'promote', 'deploy']);
  assert.deepEqual(planReleaseSteps({ from: 'windows' }).active, ['windows', 'promote', 'deploy']);
  assert.deepEqual(planReleaseSteps({ from: 'verify', skip: ['e2e'] }).active, [
    'verify',
    'desktop',
    'bundle',
    'commit',
    'publish',
    'windows',
    'promote',
    'deploy',
  ]);

  const skipPublish = planReleaseSteps({ skip: ['publish'] });
  assert.deepEqual(skipPublish.active, ['preflight', 'bump', 'verify', 'e2e', 'desktop', 'bundle', 'commit', 'deploy']);
  assert.deepEqual(skipPublish.impliedSkips, ['windows', 'promote']);

  const skipWindows = planReleaseSteps({ skip: ['windows'] });
  assert.deepEqual(skipWindows.active, ['preflight', 'bump', 'verify', 'e2e', 'desktop', 'bundle', 'commit', 'publish', 'deploy']);
  assert.deepEqual(skipWindows.impliedSkips, ['promote']);

  const skipBoth = planReleaseSteps({ skip: ['windows', 'promote'] });
  assert.deepEqual(skipBoth.impliedSkips, []);
  assert.ok(!skipBoth.active.includes('windows'));

  assert.throws(() => planReleaseSteps({ skip: ['nope'] }), /未知阶段：nope/);
  assert.throws(() => planReleaseSteps({ from: 'nope' }), /未知 --from 阶段：nope/);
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
  const src = '[package]\nname = "note-desktop"\nversion = "0.1.0"\nedition = "2021"\n\n[dependencies]\ntauri = { version = "2", features = [] }\n';
  const next = bumpCargoToml(src, '0.2.0');
  assert.match(next, /\[package\][\s\S]*version = "0\.2\.0"/);
  assert.match(next, /tauri = \{ version = "2"/);
  assert.throws(() => bumpCargoToml('[dependencies]\nserde = "1"\n', '0.2.0'), /\[package\]/);
});

test('bumpCargoLock 只改目标 crate 的 version，找不到时原样返回', () => {
  const src = '[[package]]\nname = "note-desktop"\nversion = "0.1.0"\n\n[[package]]\nname = "serde"\nversion = "1.0.0"\n';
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
  assert.match(content, /^# Changelog\n\n## \[Unreleased\]\n\n## \[0\.2\.0\] - 2026-12-21\n\n### Added\n\n- 条目一\n- 条目二\n\n## \[0\.1\.0\] - 2026-12-20/);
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
  assert.match(content, /^# Changelog\n\n> 写作规则：`## \[Unreleased\]` 只写用户可感知的变化。\n\n## \[Unreleased\]\n\n## \[0\.2\.0\] - 2026-12-21\n\n### Added\n\n- 条目一\n\n## \[0\.1\.0\]/);
});

test('archiveChangelog 拒绝空 Unreleased、缺少段与已存在的版本段', () => {
  assert.throws(() => archiveChangelog('# Changelog\n\n## [Unreleased]\n\n## [0.1.0] - 2026-12-20\n', '0.2.0', '2026-12-21'), /为空/);
  assert.throws(() => archiveChangelog('# Changelog\n\n## [0.1.0] - 2026-12-20\n\n- x\n', '0.2.0', '2026-12-21'), /Unreleased/);
  assert.throws(
    () => archiveChangelog('## [Unreleased]\n\n- x\n\n## [0.2.0] - 2026-12-20\n\n- y\n', '0.2.0', '2026-12-21'),
    /已存在/,
  );
});

test('updateReadmeDownload 重写下载段的版本号、链接与 dmg 文件名', () => {
  const src = '# note\n\n## 当前状态\n\nx\n\n## 下载安装（v0.1.0）\n\n- 旧链接 v0.1.0\n\n## 快速开始\n\n正文\n';
  const next = updateReadmeDownload(src, '0.2.0');
  assert.match(next, /## 下载安装（v0\.2\.0）/);
  assert.match(next, /releases\/tag\/v0\.2\.0/);
  assert.match(next, /Note_0\.2\.0_aarch64\.dmg/);
  assert.match(next, /Note_0\.2\.0_x64-setup\.exe/);
  assert.match(next, /SHA256SUMS-windows\.txt/);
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
  assert.match(next, /### 下载安装（macOS \/ Windows · v0\.2\.0）/);
  assert.match(next, /releases\/tag\/v0\.2\.0\) 下载/);
  assert.match(next, /`Note_0\.2\.0_aarch64\.dmg`/);
  assert.match(next, /`Note_0\.2\.0_x64-setup\.exe`/);
  assert.match(next, /SHA256SUMS-windows\.txt/);
  assert.match(next, /SmartScreen/);
  assert.match(next, /<a href="https:\/\/github\.com\/iamnowhere001\/note\/releases\/tag\/v0\.2\.0"><strong>下载 macOS 版 v0\.2\.0<\/strong><\/a>/);
  assert.ok(!next.includes('v0.1.1'));
  assert.match(next, /完整变更见 \[`CHANGELOG\.md`\]\(CHANGELOG\.md\)。/);
  assert.match(next, /## 自部署与多设备同步（BYOC）/);
  assert.match(next, /### 在线体验（Web 版）/);
});

test('当前 README 的下载入口可被发版脚本重写且保留官网入口与正文', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const next = updateReadmeDownload(readme, '9.9.9');
  assert.match(next, /^### 下载安装（macOS \/ Windows · v9\.9\.9）$/m);
  assert.match(next, /releases\/tag\/v9\.9\.9"><strong>下载桌面端 v9\.9\.9<\/strong><\/a>/);
  assert.match(next, /`Note_9\.9\.9_aarch64\.dmg`/);
  assert.match(next, /`Note_9\.9\.9_x64-setup\.exe`/);
  assert.ok(!next.includes('v0.2.1'));
  assert.ok(!next.includes('Note_0.2.1'));
  assert.match(next, /note-site-13x\.pages\.dev/);
  assert.match(next, /## 一张纸的五个时刻/);
  assert.match(next, /## 开始使用\n\n### 官网/);
});

test('releaseAssetPaths 列出 GitHub Release 需要的五个产物', () => {
  const assets = releaseAssetPaths('0.2.0', 'aarch64');
  assert.deepEqual(assets, [
    'target/release/bundle/dmg/Note_0.2.0_aarch64.dmg',
    'target/release/bundle/SHA256SUMS.txt',
    'target/release/bundle/macos/Note.app.tar.gz',
    'target/release/bundle/macos/Note.app.tar.gz.sig',
    'target/release/bundle/latest.json',
  ]);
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
  const expected = releaseAssetPaths('0.2.0', 'aarch64');
  const names = expected.map((p) => p.split('/').pop());
  assert.deepEqual(missingReleaseAssets(expected, names), []);
  assert.deepEqual(
    missingReleaseAssets(expected, names.filter((n) => n !== 'latest.json')),
    ['latest.json'],
  );
});

test('missingDualPlatformAssets 核对 macOS 5 项与 Windows 3 项独占产物', () => {
  const names = [
    'Note_0.2.2_aarch64.dmg',
    'SHA256SUMS.txt',
    'Note.app.tar.gz',
    'Note.app.tar.gz.sig',
    'latest.json',
    'Note_0.2.2_x64-setup.exe',
    'Note_0.2.2_x64-setup.exe.sig',
    'SHA256SUMS-windows.txt',
  ];
  assert.deepEqual(missingDualPlatformAssets('0.2.2', names, 'aarch64'), []);
  assert.deepEqual(missingDualPlatformAssets('0.2.2', names.slice(0, 5), 'aarch64'), [
    'Note_0.2.2_x64-setup.exe',
    'SHA256SUMS-windows.txt',
  ]);
  const noWinSig = names.filter((n) => !n.endsWith('.exe.sig'));
  assert.deepEqual(missingDualPlatformAssets('0.2.2', noWinSig, 'aarch64'), ['Note_0.2.2_x64-setup.exe.sig']);
  const wrongVersion = names.map((n) => n.replaceAll('0.2.2', '0.2.1'));
  assert.ok(missingDualPlatformAssets('0.2.2', wrongVersion, 'aarch64').includes('Note_0.2.2_x64-setup.exe'));
});

test('releaseManifestIssues 校验 latest.json 的版本与双平台条目', () => {
  assert.deepEqual(RELEASE_PLATFORM_KEYS, ['darwin-aarch64', 'windows-x86_64']);
  const ok = {
    version: '0.2.2',
    platforms: {
      'darwin-aarch64': {
        signature: 'sig-mac',
        url: 'https://github.com/iamnowhere001/note/releases/download/v0.2.2/Note.app.tar.gz',
      },
      'windows-x86_64': {
        signature: 'sig-win',
        url: 'https://github.com/iamnowhere001/note/releases/download/v0.2.2/Note_0.2.2_x64-setup.exe',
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
  const failed = evaluateHeadCiResult({ status: 'completed', conclusion: 'failure', url: 'https://example.test/run/2' });
  assert.equal(failed.ok, false);
  assert.equal(failed.known, true);
  assert.match(failed.reason, /failure/);
  assert.equal(evaluateHeadCiResult({ status: 'completed', conclusion: '' }).ok, false);
});
