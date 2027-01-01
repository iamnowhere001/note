/**
 * 发版 bump 阶段的内存预演（release-flow.mjs 与单测共用）：读仓库现有文件 → 返回将写入的全部文件内容。
 * 纯 IO 函数（不落盘、不联网）：版本号八处（含 Android 三文件与桌面 / Android 的 Cargo.lock）、
 * CHANGELOG Unreleased 归档、README 中英下载段更新；缺段或版本段已存在时抛错。
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  archiveChangelog,
  bumpCargoLock,
  bumpCargoToml,
  bumpJsonVersion,
  bumpWorkerTypes,
  localDateStamp,
  updateReadmeDownload,
  updateReadmeDownloadEn,
} from './release-lib.mjs';

export function computeBumpPlan({ root, version, today = localDateStamp() }) {
  const next = {};
  const set = (rel, content) => {
    next[rel] = content;
  };
  const read = (rel) => readFileSync(join(root, rel), 'utf8');
  const jsonVersion = (rel) => bumpJsonVersion(read(rel), version);
  const tomlVersion = (rel) => bumpCargoToml(read(rel), version);
  const files = {
    'package.json': jsonVersion('package.json'),
    'apps/desktop/package.json': jsonVersion('apps/desktop/package.json'),
    'apps/desktop/src-tauri/tauri.conf.json': jsonVersion('apps/desktop/src-tauri/tauri.conf.json'),
    'apps/desktop/src-tauri/Cargo.toml': tomlVersion('apps/desktop/src-tauri/Cargo.toml'),
    'apps/mobile/package.json': jsonVersion('apps/mobile/package.json'),
    'apps/mobile/src-tauri/tauri.conf.json': jsonVersion('apps/mobile/src-tauri/tauri.conf.json'),
    'apps/mobile/src-tauri/Cargo.toml': tomlVersion('apps/mobile/src-tauri/Cargo.toml'),
    'apps/worker/src/types.ts': bumpWorkerTypes(read('apps/worker/src/types.ts'), version),
  };
  for (const [lockPath, crateName] of [
    ['apps/desktop/src-tauri/Cargo.lock', 'note-desktop'],
    ['apps/mobile/src-tauri/Cargo.lock', 'note-mobile'],
  ]) {
    if (!existsSync(join(root, lockPath))) continue;
    const before = read(lockPath);
    const after = bumpCargoLock(before, crateName, version);
    if (after !== before) set(lockPath, after);
  }
  for (const [rel, content] of Object.entries(files)) set(rel, content);

  let archived;
  try {
    archived = archiveChangelog(read('CHANGELOG.md'), version, today);
  } catch (err) {
    throw new Error(`${err.message}\n请先把待发布内容写进 CHANGELOG.md 的 Unreleased（pnpm close-card 会自动追加）。`);
  }
  set('CHANGELOG.md', archived.content);

  set('README.md', updateReadmeDownload(read('README.md'), version));
  if (existsSync(join(root, 'README_EN.md'))) {
    set('README_EN.md', updateReadmeDownloadEn(read('README_EN.md'), version));
  }
  return { files: next, entries: archived.entries, notes: archived.notes };
}
