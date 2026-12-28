import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CLI = join(ROOT, 'scripts/windows-release.mjs');
const V = '0.2.0';

function run(args, opts = {}) {
  return spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd: ROOT, ...opts });
}

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'note-win-release-test-'));
  const bundle = join(dir, 'bundle');
  const nsis = join(bundle, 'nsis');
  mkdirSync(nsis, { recursive: true });
  writeFileSync(join(nsis, `Note_${V}_x64-setup.exe`), 'fake-installer');
  writeFileSync(join(nsis, `Note_${V}_x64-setup.exe.sig`), 'sig-content\n');
  writeFileSync(join(nsis, 'Note_0.1.9_x64-setup.exe'), 'old-installer');
  writeFileSync(join(nsis, 'Note_0.1.9_x64-setup.exe.sig'), 'old-sig');
  const existing = join(dir, 'existing-latest.json');
  writeFileSync(
    existing,
    JSON.stringify(
      {
        version: V,
        notes: '已有更新说明',
        pub_date: '2026-12-25T14:59:39Z',
        platforms: {
          'darwin-aarch64': {
            signature: 'mac-sig',
            url: `https://github.com/iamnowhere001/note/releases/download/v${V}/note-${V}-macos-arm64.app.tar.gz`,
          },
        },
      },
      null,
      2,
    ),
  );
  return { dir, bundle, nsis, existing };
}

const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const WIN_EXE = `note-${V}-windows-x64-setup.exe`;

test('prepare → merge → publish 计划：本地模拟 Windows 产物整理与清单合并全链路', () => {
  const f = fixture();
  try {
    const prepare = run(['prepare', '--bundle-dir', f.bundle, '--version', V, '--pub-date', '2026-12-26T00:00:00Z']);
    assert.equal(prepare.status, 0, prepare.stderr);
    const windowsDir = join(f.bundle, 'windows');
    assert.ok(existsSync(join(windowsDir, WIN_EXE)));
    assert.ok(existsSync(join(windowsDir, `${WIN_EXE}.sig`)));
    assert.ok(existsSync(join(windowsDir, `${WIN_EXE}.sha256`)));
    assert.ok(existsSync(join(windowsDir, 'latest-windows.json')));
    assert.equal(readFileSync(join(windowsDir, WIN_EXE), 'utf8'), 'fake-installer');
    assert.equal(readFileSync(join(windowsDir, `${WIN_EXE}.sig`), 'utf8'), 'sig-content\n');
    assert.equal(readFileSync(join(windowsDir, `${WIN_EXE}.sha256`), 'utf8'), `${sha256('fake-installer')}  ${WIN_EXE}\n`);

    const fragment = JSON.parse(readFileSync(join(windowsDir, 'latest-windows.json'), 'utf8'));
    assert.equal(fragment.version, V);
    // 片段 notes 取 CHANGELOG 对应版本段（合并时仍以已有 macOS 清单的 notes 为准）
    assert.match(fragment.notes, /^### Added/);
    assert.equal(fragment.pub_date, '2026-12-26T00:00:00Z');
    assert.deepEqual(fragment.platforms['windows-x86_64'], {
      signature: 'sig-content',
      url: `https://github.com/iamnowhere001/note/releases/download/v${V}/${WIN_EXE}`,
    });

    const mergedPath = join(f.dir, 'merged-latest.json');
    const merge = run(['merge', '--existing', f.existing, '--fragment', join(windowsDir, 'latest-windows.json'), '--out', mergedPath]);
    assert.equal(merge.status, 0, merge.stderr);
    const merged = JSON.parse(readFileSync(mergedPath, 'utf8'));
    assert.equal(merged.notes, '已有更新说明');
    assert.equal(merged.pub_date, '2026-12-25T14:59:39Z');
    assert.deepEqual(merged.platforms['darwin-aarch64'], {
      signature: 'mac-sig',
      url: `https://github.com/iamnowhere001/note/releases/download/v${V}/note-${V}-macos-arm64.app.tar.gz`,
    });
    assert.equal(merged.platforms['windows-x86_64'].signature, 'sig-content');

    const publish = run(['publish', '--dry-run', '--bundle-dir', f.bundle, '--version', V]);
    assert.equal(publish.status, 0, publish.stderr);
    assert.match(publish.stdout, /gh release download v0\.2\.0/);
    assert.match(publish.stdout, new RegExp(WIN_EXE.replace(/\./g, '\\.')));
    assert.match(publish.stdout, new RegExp(`${WIN_EXE.replace(/\./g, '\\.')}\\.sha256`));
    assert.match(publish.stdout, /gh release upload v0\.2\.0/);
    assert.match(publish.stdout, /latest\.json/);
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

test('prepare 兼容旧版 nsis.zip 更新包：暂存为规范 zip 名并指向该更新包', () => {
  const f = fixture();
  try {
    rmSync(join(f.nsis, `Note_${V}_x64-setup.exe.sig`));
    writeFileSync(join(f.nsis, `Note_${V}_x64-setup.nsis.zip`), 'fake-updater');
    writeFileSync(join(f.nsis, `Note_${V}_x64-setup.nsis.zip.sig`), 'zip-sig\n');
    const prepare = run(['prepare', '--bundle-dir', f.bundle, '--version', V, '--pub-date', '2026-12-26T00:00:00Z']);
    assert.equal(prepare.status, 0, prepare.stderr);
    const windowsDir = join(f.bundle, 'windows');
    const zipName = `note-${V}-windows-x64-setup.nsis.zip`;
    assert.equal(readFileSync(join(windowsDir, zipName), 'utf8'), 'fake-updater');
    assert.equal(readFileSync(join(windowsDir, `${zipName}.sig`), 'utf8'), 'zip-sig\n');
    const fragment = JSON.parse(readFileSync(join(windowsDir, 'latest-windows.json'), 'utf8'));
    assert.equal(fragment.platforms['windows-x86_64'].signature, 'zip-sig');
    assert.equal(
      fragment.platforms['windows-x86_64'].url,
      `https://github.com/iamnowhere001/note/releases/download/v${V}/${zipName}`,
    );
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

test('chain 一条命令本地跑通：prepare + merge 落盘，publish 只打印计划不联网', () => {
  const f = fixture();
  try {
    const outDir = join(f.bundle, 'windows');
    const res = run(['chain', '--bundle-dir', f.bundle, '--version', V, '--existing', f.existing, '--out', outDir, '--pub-date', '2026-12-26T00:00:00Z']);
    assert.equal(res.status, 0, res.stderr);
    const merged = JSON.parse(readFileSync(join(outDir, 'latest.json'), 'utf8'));
    assert.deepEqual(Object.keys(merged.platforms).sort(), ['darwin-aarch64', 'windows-x86_64']);
    assert.match(res.stdout, /gh release upload v0\.2\.0/);
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

test('chain --dry-run 不写盘、不依赖本地产物', () => {
  const f = fixture();
  try {
    const empty = join(f.dir, 'empty-bundle');
    const outDir = join(f.dir, 'out');
    const res = run(['chain', '--dry-run', '--bundle-dir', empty, '--version', V, '--existing', f.existing, '--out', outDir]);
    assert.equal(res.status, 0, res.stderr);
    assert.equal(existsSync(outDir), false);
    assert.match(res.stdout, /\[prepare\]\[dry-run\]/);
    assert.match(res.stdout, /\[publish\]/);
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

test('缺少签名或产物目录时 prepare 明确失败', () => {
  const f = fixture();
  try {
    rmSync(join(f.nsis, `Note_${V}_x64-setup.exe.sig`));
    const noSig = run(['prepare', '--bundle-dir', f.bundle, '--version', V]);
    assert.equal(noSig.status, 1);
    assert.match(noSig.stderr, /签名/);
    const noDir = run(['prepare', '--bundle-dir', join(f.dir, 'missing'), '--version', V]);
    assert.equal(noDir.status, 1);
    assert.match(noDir.stderr, /找不到 Windows 产物目录/);
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

test('merge 版本不一致时拒绝写出清单', () => {
  const f = fixture();
  try {
    const prepare = run(['prepare', '--bundle-dir', f.bundle, '--version', V, '--pub-date', '2026-12-26T00:00:00Z']);
    assert.equal(prepare.status, 0, prepare.stderr);
    const oldExisting = join(f.dir, 'old-latest.json');
    writeFileSync(oldExisting, JSON.stringify({ version: '0.1.9', platforms: { 'darwin-aarch64': { signature: 'm', url: 'u' } } }));
    const out = join(f.dir, 'should-not-exist.json');
    const res = run(['merge', '--existing', oldExisting, '--fragment', join(f.bundle, 'windows/latest-windows.json'), '--out', out]);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /不一致/);
    assert.equal(existsSync(out), false);
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});

test('publish 在 CI 无本地 latest.json 时：下载已有清单合并，上传规范名产物并最后上传 latest.json', () => {
  const f = fixture();
  try {
    // 模拟 Tauri 2 真实产物（安装包本身即更新包，签名为 -setup.exe.sig），且 bundle 根目录没有 latest.json
    const bundle = join(f.dir, 'win-bundle');
    const nsis = join(bundle, 'nsis');
    mkdirSync(nsis, { recursive: true });
    writeFileSync(join(nsis, `Note_${V}_x64-setup.exe`), 'fake-installer');
    writeFileSync(join(nsis, `Note_${V}_x64-setup.exe.sig`), 'sig-content\n');
    const prepare = run(['prepare', '--bundle-dir', bundle, '--version', V, '--pub-date', '2026-12-26T00:00:00Z']);
    assert.equal(prepare.status, 0, prepare.stderr);

    const bin = join(f.dir, 'bin');
    mkdirSync(bin);
    const fakeGh = join(bin, 'gh');
    writeFileSync(
      fakeGh,
      [
        '#!/bin/sh',
        'echo "$@" >> "$FAKE_GH_LOG"',
        'if [ "$1" = "release" ] && [ "$2" = "download" ]; then',
        '  dir=""',
        '  prev=""',
        '  for a in "$@"; do',
        '    if [ "$prev" = "--dir" ]; then dir="$a"; fi',
        '    prev="$a"',
        '  done',
        '  cp "$FAKE_GH_LATEST" "$dir/latest.json" || exit 1',
        'fi',
        'if [ "$1" = "release" ] && [ "$2" = "upload" ]; then',
        '  last=""',
        '  for a in "$@"; do last="$a"; done',
        '  case "$last" in */latest.json) cp "$last" "$FAKE_GH_UPLOADED_LATEST" ;; esac',
        'fi',
        'exit 0',
        '',
      ].join('\n'),
      { mode: 0o755 },
    );
    const logPath = join(f.dir, 'gh.log');
    const uploadedPath = join(f.dir, 'uploaded-latest.json');
    const res = run(['publish', '--bundle-dir', bundle, '--version', V, '--tag', `v${V}`], {
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        FAKE_GH_LOG: logPath,
        FAKE_GH_LATEST: f.existing,
        FAKE_GH_UPLOADED_LATEST: uploadedPath,
      },
    });
    assert.equal(res.status, 0, res.stderr || res.stdout);

    const uploaded = JSON.parse(readFileSync(uploadedPath, 'utf8'));
    assert.equal(uploaded.version, V);
    assert.equal(uploaded.notes, '已有更新说明');
    assert.equal(uploaded.pub_date, '2026-12-25T14:59:39Z');
    assert.deepEqual(uploaded.platforms['darwin-aarch64'], {
      signature: 'mac-sig',
      url: `https://github.com/iamnowhere001/note/releases/download/v${V}/note-${V}-macos-arm64.app.tar.gz`,
    });
    assert.deepEqual(uploaded.platforms['windows-x86_64'], {
      signature: 'sig-content',
      url: `https://github.com/iamnowhere001/note/releases/download/v${V}/${WIN_EXE}`,
    });

    const calls = readFileSync(logPath, 'utf8').trim().split('\n');
    assert.match(calls[0], /^release download v0\.2\.0 .*--dir /);
    const exeRe = WIN_EXE.replace(/\./g, '\\.');
    assert.match(calls[1], new RegExp(`^release upload v0\\.2\\.0 .*/${exeRe} .*/${exeRe}\\.sig .*/${exeRe}\\.sha256$`));
    assert.match(calls[calls.length - 1], /^release upload v0\.2\.0 .*latest\.json$/);
  } finally {
    rmSync(f.dir, { recursive: true, force: true });
  }
});
