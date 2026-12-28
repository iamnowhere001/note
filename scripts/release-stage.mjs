/**
 * macOS 发布资产暂存（被 scripts/release.mjs 与单测共用）：
 * 把 Tauri 原始产物（Note_<v>_<arch>.dmg、Note.app.tar.gz + .sig）按规范名复制到
 * target/release/bundle/release-assets/note-<v>-macos-<arch>.*，并写入 .sha256 校验文件；
 * 上传只取暂存目录，原始产物保留在原位。
 */
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { macosAssetNames } from './release-lib.mjs';

export function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

/** 暂存 dmg（+ .sha256）与更新包（+ .sha256 + .sig）；返回规范名与路径，调用方随后写 latest.json 并 `copyManifestToStage` */
export function stageMacosAssets({ bundleDir, dmgDir, macosDir, version, arch, dmgFile, tarball, sigFile }) {
  const names = macosAssetNames(version, arch);
  const stageDir = join(bundleDir, 'release-assets');
  rmSync(stageDir, { recursive: true, force: true });
  mkdirSync(stageDir, { recursive: true });
  const dmgPath = join(dmgDir, dmgFile);
  copyFileSync(dmgPath, join(stageDir, names.dmg));
  writeFileSync(join(stageDir, names.dmgSha256), `${sha256File(dmgPath)}  ${names.dmg}\n`);
  const tarballPath = join(macosDir, tarball);
  copyFileSync(tarballPath, join(stageDir, names.updater));
  writeFileSync(join(stageDir, names.updaterSha256), `${sha256File(tarballPath)}  ${names.updater}\n`);
  copyFileSync(join(macosDir, sigFile), join(stageDir, names.updaterSig));
  return { names, stageDir, dmgPath, tarballPath };
}

/** 把已写好的 latest.json 复制一份进暂存目录，一起上传 */
export function copyManifestToStage({ stageDir, manifestPath, names }) {
  copyFileSync(manifestPath, join(stageDir, names.manifest));
}