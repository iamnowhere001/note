import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  WINDOWS_PLATFORM_KEY,
  buildWindowsFragment,
  mergeWindowsManifest,
  missingWindowsArtifacts,
  pickWindowsArtifacts,
  windowsAssetUrl,
  windowsStagedNames,
} from './windows-release-lib.mjs';

const V = '0.2.0';
const FILES = [
  'Note_0.2.0_x64-setup.exe',
  'Note_0.2.0_x64-setup.nsis.zip',
  'Note_0.2.0_x64-setup.nsis.zip.sig',
  'Note_0.1.9_x64-setup.exe',
  'Note_0.1.9_x64-setup.nsis.zip',
  'Note_0.1.9_x64-setup.nsis.zip.sig',
  'config.json',
];

test('按版本挑选 Windows 安装包、更新包与签名，忽略其它版本', () => {
  const picked = pickWindowsArtifacts(FILES, V);
  assert.deepEqual(picked, {
    installer: 'Note_0.2.0_x64-setup.exe',
    updater: 'Note_0.2.0_x64-setup.nsis.zip',
    signature: 'Note_0.2.0_x64-setup.nsis.zip.sig',
  });
  assert.deepEqual(missingWindowsArtifacts(picked), []);
});

test('Tauri 2 真实产物：安装包本身作为更新包，签名为 -setup.exe.sig', () => {
  const picked = pickWindowsArtifacts(['Note_0.2.0_x64-setup.exe', 'Note_0.2.0_x64-setup.exe.sig'], V);
  assert.deepEqual(picked, {
    installer: 'Note_0.2.0_x64-setup.exe',
    updater: 'Note_0.2.0_x64-setup.exe',
    signature: 'Note_0.2.0_x64-setup.exe.sig',
  });
  assert.deepEqual(missingWindowsArtifacts(picked), []);
});

test('缺件时逐项报出缺失的 Windows 产物', () => {
  const picked = pickWindowsArtifacts(['Note_0.2.0_x64-setup.exe', 'Note_0.2.0_x64-setup.nsis.zip'], V);
  assert.equal(picked.signature, null);
  const missing = missingWindowsArtifacts(picked);
  assert.equal(missing.length, 1);
  assert.match(missing[0], /签名/);
  assert.equal(missingWindowsArtifacts({}).length, 3);
  assert.equal(missingWindowsArtifacts(pickWindowsArtifacts([], V)).length, 3);
});

test('windowsStagedNames 把 Tauri 产物映射为 note-<版本>-windows-x64 规范发布名', () => {
  const tauri2 = { installer: 'Note_0.2.0_x64-setup.exe', updater: 'Note_0.2.0_x64-setup.exe', signature: 'Note_0.2.0_x64-setup.exe.sig' };
  assert.deepEqual(windowsStagedNames(V, tauri2), {
    installer: 'note-0.2.0-windows-x64-setup.exe',
    updater: 'note-0.2.0-windows-x64-setup.exe',
    signature: 'note-0.2.0-windows-x64-setup.exe.sig',
    sha256: 'note-0.2.0-windows-x64-setup.exe.sha256',
  });
  const legacyZip = { installer: 'Note_0.2.0_x64-setup.exe', updater: 'Note_0.2.0_x64-setup.nsis.zip', signature: 'Note_0.2.0_x64-setup.nsis.zip.sig' };
  assert.deepEqual(windowsStagedNames(V, legacyZip), {
    installer: 'note-0.2.0-windows-x64-setup.exe',
    updater: 'note-0.2.0-windows-x64-setup.nsis.zip',
    signature: 'note-0.2.0-windows-x64-setup.nsis.zip.sig',
    sha256: 'note-0.2.0-windows-x64-setup.exe.sha256',
  });
});

test('Windows 更新包下载 URL 指向对应 tag 的 Release 资产', () => {
  assert.equal(
    windowsAssetUrl('iamnowhere001/note', V, 'Note_0.2.0_x64-setup.nsis.zip'),
    'https://github.com/iamnowhere001/note/releases/download/v0.2.0/Note_0.2.0_x64-setup.nsis.zip',
  );
});

test('Windows 更新清单片段包含 version / notes / pub_date 与 windows-x86_64 条目', () => {
  const fragment = buildWindowsFragment({
    version: V,
    notes: '本次更新',
    pubDate: '2026-12-26T00:00:00Z',
    signature: 'sig-content',
    url: 'https://example.com/Note_0.2.0_x64-setup.nsis.zip',
  });
  assert.equal(fragment.version, V);
  assert.equal(fragment.notes, '本次更新');
  assert.equal(fragment.pub_date, '2026-12-26T00:00:00Z');
  assert.deepEqual(fragment.platforms, {
    [WINDOWS_PLATFORM_KEY]: {
      signature: 'sig-content',
      url: 'https://example.com/Note_0.2.0_x64-setup.nsis.zip',
    },
  });
  assert.throws(() => buildWindowsFragment({ version: V, notes: '', pubDate: '', signature: '', url: 'x' }), /签名为空/);
});

test('合并 latest.json 保留 darwin 条目与顶层字段，只新增 windows-x86_64', () => {
  const existing = {
    version: V,
    notes: '已有更新说明',
    pub_date: '2026-12-25T14:59:39Z',
    platforms: {
      'darwin-aarch64': { signature: 'mac-sig', url: 'https://example.com/Note.app.tar.gz' },
    },
  };
  const fragment = buildWindowsFragment({
    version: V,
    notes: 'Windows 构建时间不同不应覆盖',
    pubDate: '2026-12-26T08:00:00Z',
    signature: 'win-sig',
    url: 'https://example.com/Note_0.2.0_x64-setup.nsis.zip',
  });
  const merged = mergeWindowsManifest(existing, fragment);
  assert.equal(merged.version, V);
  assert.equal(merged.notes, '已有更新说明');
  assert.equal(merged.pub_date, '2026-12-25T14:59:39Z');
  assert.deepEqual(merged.platforms['darwin-aarch64'], existing.platforms['darwin-aarch64']);
  assert.deepEqual(merged.platforms[WINDOWS_PLATFORM_KEY], {
    signature: 'win-sig',
    url: 'https://example.com/Note_0.2.0_x64-setup.nsis.zip',
  });
  // 不修改入参
  assert.equal(existing.platforms[WINDOWS_PLATFORM_KEY], undefined);
  assert.equal(Object.keys(existing.platforms).length, 1);
});

test('重复合并时替换旧的 windows 条目且不丢其它平台', () => {
  const first = mergeWindowsManifest(
    { version: V, platforms: { 'darwin-aarch64': { signature: 'm', url: 'm' }, 'windows-x86_64': { signature: 'old', url: 'old' } } },
    buildWindowsFragment({ version: V, notes: '', pubDate: '', signature: 'new', url: 'new-url' }),
  );
  assert.equal(first.platforms['windows-x86_64'].signature, 'new');
  assert.deepEqual(first.platforms['darwin-aarch64'], { signature: 'm', url: 'm' });
});

test('版本不一致或片段不完整时拒绝合并', () => {
  const existing = { version: '0.2.0', platforms: {} };
  const older = buildWindowsFragment({ version: '0.1.9', notes: '', pubDate: '', signature: 's', url: 'u' });
  assert.throws(() => mergeWindowsManifest(existing, older), /版本.*不一致/);
  assert.throws(() => mergeWindowsManifest(existing, { version: '0.2.0', platforms: {} }), /缺少 platforms/);
  assert.throws(() => mergeWindowsManifest(existing, { version: '0.2.0', platforms: { 'windows-x86_64': { signature: '', url: 'u' } } }), /signature/);
  assert.throws(() => mergeWindowsManifest(null, older), /不是合法对象/);
});