#!/usr/bin/env node
/**
 * 桌面端发布脚本：校验版本号一致 → `tauri build`（release，产物在仓库根 target/release/bundle/）
 * → 检查签名状态 → 按规范名把产物暂存到 target/release/bundle/release-assets/（note-<version>-macos-<arch>.{dmg,dmg.sha256,app.tar.gz,app.tar.gz.sha256,app.tar.gz.sig}）
 * → 生成 latest.json（应用内更新清单，url 指向规范更新包名）
 * →（可选 `--publish`）创建/更新 GitHub Release 并上传暂存目录全部产物（幂等，可重复运行；加 `--draft` 只建草稿、不公开、不设 Latest，
 *   由 `pnpm release` 的 windows / promote 阶段补齐 Windows 产物并转正）。
 * 用法：pnpm desktop:release [--dry-run] [--skip-build] [--publish] [--draft] [--notes-file <md>]
 * 签名/公证策略、updater 密钥与 GitHub Release 发布步骤见 docs/release.md。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MACOS_STAGE_REL, macosAssetNames, manifestNotes, releaseAssetPaths } from './release-lib.mjs';
import { copyManifestToStage, stageMacosAssets } from './release-stage.mjs';
import { ensureGhAuth, ghAuthHint } from './gh-auth.mjs';
import { applyProxyEnv, runRetry } from './release-net.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const proxyInfo = applyProxyEnv();
const BUNDLE_DIR = join(ROOT, 'target/release/bundle');
const DMG_DIR = join(BUNDLE_DIR, 'dmg');
const MACOS_DIR = join(BUNDLE_DIR, 'macos');
const APP_PATH = join(MACOS_DIR, 'Note.app');
const DEFAULT_KEY_PATH = join(homedir(), '.tauri', 'note.key');
const REPO_SLUG = process.env.NOTE_RELEASE_REPO ?? 'iamnowhere001/note';
const dryRun = process.argv.includes('--dry-run');
const skipBuild = process.argv.includes('--skip-build');
const publish = process.argv.includes('--publish');
/** 草稿模式（仅 --publish 时生效）：创建 Release 用 --draft，不带 --latest；已正式发布则跳过重复上传 */
const draft = process.argv.includes('--draft');
const notesIdx = process.argv.indexOf('--notes-file');
const notesFileArg = notesIdx >= 0 ? process.argv[notesIdx + 1] : null;

function fail(msg) {
  process.stderr.write(`\n✗ ${msg}\n`);
  process.exit(1);
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function run(bin, args, opts = {}) {
  if (dryRun) {
    process.stdout.write(`[dry-run] $ ${bin} ${args.join(' ')}\n`);
    return { status: 0, stdout: '', stderr: '' };
  }
  if (opts.net) {
    return runRetry(bin, args, {
      cwd: opts.cwd ?? ROOT,
      env: opts.env ?? process.env,
      timeoutMs: opts.timeoutMs ?? 60000,
      attempts: opts.attempts ?? 3,
      delayMs: 2500,
      onRetry: ({ attempt, nextDelayMs }) =>
        console.log(`  ⚠ ${bin} ${args[0] ?? ''} 网络抖动（第 ${attempt} 次失败），${Math.round(nextDelayMs / 1000)}s 后重试…`),
    });
  }
  const res = spawnSync(bin, args, {
    cwd: opts.cwd ?? ROOT,
    encoding: 'utf8',
    stdio: opts.inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'],
    env: opts.env ?? process.env,
    ...(opts.timeoutMs ? { timeout: opts.timeoutMs } : {}),
  });
  if (res.error) return { status: 1, stdout: '', stderr: String(res.error.message ?? res.error) };
  return { status: res.status ?? 1, stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
}

/** updater 签名环境：优先用外部传入的 TAURI_SIGNING_PRIVATE_KEY，否则用本机 ~/.tauri/note.key（不提交进仓库） */
function signingEnv() {
  if (process.env.TAURI_SIGNING_PRIVATE_KEY) return process.env;
  if (!existsSync(DEFAULT_KEY_PATH)) {
    fail(
      `找不到 updater 签名私钥：${DEFAULT_KEY_PATH}\n` +
        '先生成密钥对：pnpm --filter @note/desktop exec tauri signer generate -w ~/.tauri/note.key --ci\n' +
        '并把 ~/.tauri/note.key.pub 的内容填进 tauri.conf.json 的 plugins.updater.pubkey（私钥只放本机/CI secret）。',
    );
  }
  return { ...process.env, TAURI_SIGNING_PRIVATE_KEY: DEFAULT_KEY_PATH };
}

if (process.platform !== 'darwin') fail('当前发布脚本只支持 macOS（dmg / .app）。');
if (process.arch !== 'arm64') fail('当前发布资产只发布 macOS Apple Silicon（arm64）；请在 arm64 Mac 上构建，或用 `--skip desktop` 跳过桌面端。');

// 1) 版本号一致性：root package.json = desktop package.json = tauri.conf.json = Cargo.toml（Cargo.lock 由 bump 同步）
const cargoToml = readFileSync(join(ROOT, 'apps/desktop/src-tauri/Cargo.toml'), 'utf8');
const cargoPkgSection = cargoToml.slice(cargoToml.indexOf('[package]')).split('\n[')[0];
const versions = {
  'package.json': readJson(join(ROOT, 'package.json')).version,
  'apps/desktop/package.json': readJson(join(ROOT, 'apps/desktop/package.json')).version,
  'apps/desktop/src-tauri/tauri.conf.json': readJson(join(ROOT, 'apps/desktop/src-tauri/tauri.conf.json')).version,
  'apps/desktop/src-tauri/Cargo.toml': /^version\s*=\s*"([^"]+)"/m.exec(cargoPkgSection)?.[1],
};
const unique = [...new Set(Object.values(versions))];
if (unique.length !== 1) {
  fail(`版本号不一致，请先统一（规则见 docs/release.md）：\n${Object.entries(versions).map(([k, v]) => `  ${k}: ${v}`).join('\n')}`);
}
const version = unique[0];
const workerVersion = /APP_VERSION\s*=\s*'([^']+)'/.exec(readFileSync(join(ROOT, 'apps/worker/src/types.ts'), 'utf8'))?.[1];
if (workerVersion !== version) {
  fail(`apps/worker/src/types.ts 的 APP_VERSION=${workerVersion ?? '缺失'} 与 package.json=${version} 不一致，请同步后重试。`);
}
console.log(`note 桌面端发布 v${version}${dryRun ? '（dry-run）' : ''}`);
if (proxyInfo && !dryRun) console.log(`网络代理：${proxyInfo.source} → ${proxyInfo.url}`);

// 2) 构建（带 updater 签名密钥：createUpdaterArtifacts 会产出 Note.app.tar.gz + .sig）
const buildEnv = dryRun ? process.env : signingEnv();
if (skipBuild) {
  console.log('② 跳过构建（--skip-build）');
} else {
  console.log('② 构建 release 安装包（tauri build，含 updater 更新包签名）…');
  const build = run('pnpm', ['--filter', '@note/desktop', 'desktop:build'], { inherit: !dryRun, env: buildEnv });
  if (build.status !== 0) fail('tauri build 失败；修复后重试（未生成发布产物）。');
}

if (dryRun) {
  const preview = macosAssetNames(version, process.arch);
  console.log(`[dry-run] 将检查 ${APP_PATH.replace(ROOT + '/', '')} 签名状态，把 dmg / 更新包 / 签名按规范名暂存到 ${MACOS_STAGE_REL}/（并写入 .sha256）`);
  console.log(`[dry-run] 将生成 ${BUNDLE_DIR.replace(ROOT + '/', '')}/latest.json，macOS 更新地址指向 ${preview.updater}`);
  if (publish) {
    const mode = draft ? '草稿（--draft，不公开、不设为 Latest）' : '（--latest 正式版）';
    console.log(`[dry-run] 将用 gh 创建或更新 GitHub Release v${version}${mode} 并上传：${preview.dmg}、${preview.dmgSha256}、${preview.updater}、${preview.updaterSha256}、${preview.updaterSig}、${preview.manifest}`);
  }
  console.log('发布说明：docs/release.md');
  process.exit(0);
}

// 3) 找到 dmg 并检查
if (!existsSync(DMG_DIR)) fail(`找不到 dmg 目录：${DMG_DIR}\n请先运行 pnpm desktop:release（去掉 --skip-build）。`);
const dmgs = readdirSync(DMG_DIR).filter((f) => f.endsWith('.dmg')).sort();
if (!dmgs.length) fail(`没有找到 .dmg 产物：${DMG_DIR}`);
const expected = `Note_${version}_`;
const latest = dmgs.filter((f) => f.includes(expected));
if (!latest.length) fail(`没有找到版本 v${version} 的 dmg（现有：${dmgs.join(', ')}）；可能 tauri.conf.json 的 version 未生效，清理后重试。`);

// 4) 签名状态：必须整包自洽（codesign --verify 通过）才允许发布；只报告签名类型，不伪造签名/公证
// 注意：不配 signingIdentity 时只有主程序被链接器签名，第三方下载会被 Gatekeeper 报「已损坏」，所以校验失败直接 fail。
let signState = '未检测到签名信息';
if (existsSync(APP_PATH)) {
  const dv = run('codesign', ['-dv', '--verbose=2', APP_PATH]);
  const info = `${dv.stderr}\n${dv.stdout}`;
  const verify = run('codesign', ['--verify', '--deep', '--strict', APP_PATH]);
  const verifyInfo = `${verify.stderr}\n${verify.stdout}`.trim().split('\n').slice(-3).join(' / ');
  if (verify.status !== 0) {
    fail(
      `Note.app 整包签名校验失败（codesign --verify --deep --strict）：${verifyInfo || '未知错误'}\n` +
        '请确认 tauri.conf.json 的 bundle.macOS.signingIdentity 为 "-"（ad-hoc 整包签名）后重新构建；否则第三方下载会被 Gatekeeper 报「已损坏」。',
    );
  }
  if (/Signature=adhoc/i.test(info)) signState = 'ad-hoc 整包签名（未公证，首次打开需在「系统设置 → 隐私与安全性」点「仍要打开」，见 docs/release.md）';
  else if (/Authority=Developer ID Application/i.test(info)) signState = 'Developer ID 签名（仍需确认是否已公证）';
  else if (/Authority=/i.test(info)) signState = '已签名（请确认是否为 Developer ID 且已公证）';
  else signState = '已签名（未识别签名类型，codesign --verify 通过）';
} else {
  signState = '未找到 Note.app（只打包了 dmg，无法校验整包签名）';
}

// 5) 发布资产整理：对齐 Quiet 形式 note-<version>-macos-<arch>.<ext>（+ .sha256 / .sig），上传只取暂存目录
const arch = process.arch === 'arm64' ? 'aarch64' : process.arch === 'x64' ? 'x86_64' : process.arch;
const dmgFile = latest.find((f) => f.includes(`Note_${version}_${arch}`)) ?? latest[0];

// 6) 应用内更新清单 latest.json（Tauri updater）：需要 macOS 更新包 Note.app.tar.gz 与同名 .sig
const tarballs = existsSync(MACOS_DIR) ? readdirSync(MACOS_DIR).filter((f) => f.endsWith('.app.tar.gz')).sort() : [];
if (!tarballs.length) {
  fail(`没有找到更新包 ${MACOS_DIR.replace(ROOT + '/', '')}/*.app.tar.gz；请确认 tauri.conf.json 的 bundle.createUpdaterArtifacts=true 且构建时带了签名密钥。`);
}
const tarball = tarballs.includes('Note.app.tar.gz') ? 'Note.app.tar.gz' : tarballs[tarballs.length - 1];
const sigPath = join(MACOS_DIR, `${tarball}.sig`);
if (!existsSync(sigPath)) fail(`没有找到更新包签名：${sigPath.replace(ROOT + '/', '')}；构建时未带 TAURI_SIGNING_PRIVATE_KEY 或签名失败。`);
const signature = readFileSync(sigPath, 'utf8').trim();
if (!signature) fail(`更新包签名为空：${sigPath.replace(ROOT + '/', '')}`);
const staged = stageMacosAssets({
  bundleDir: BUNDLE_DIR,
  dmgDir: DMG_DIR,
  macosDir: MACOS_DIR,
  version,
  arch: process.arch,
  dmgFile,
  tarball,
  sigFile: `${tarball}.sig`,
});
const { names: assetNames } = staged;
console.log(`③ 产物：${MACOS_STAGE_REL}/${assetNames.dmg}（${(statSync(staged.dmgPath).size / 1024 / 1024).toFixed(1)} MB）· ${signState}`);
const assetUrl = `https://github.com/${REPO_SLUG}/releases/download/v${version}/${assetNames.updater}`;
// notes 写入该版本 CHANGELOG 段：应用内「更新内容」直接读取展示（缺失时回退一行版本说明）
const changelogSrc = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8');
const manifest = {
  version,
  notes: manifestNotes(changelogSrc, version),
  pub_date: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
  platforms: {
    [`darwin-${arch}`]: { signature, url: assetUrl },
  },
};
const manifestPath = join(BUNDLE_DIR, 'latest.json');
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
copyManifestToStage({ stageDir: staged.stageDir, manifestPath, names: assetNames });
console.log(`④ 更新清单已写入：${manifestPath.replace(ROOT + '/', '')}（darwin-${arch} → ${assetUrl}）`);
console.log(`⑤ 发布资产已暂存：${MACOS_STAGE_REL}/（${assetNames.dmg}、${assetNames.dmgSha256}、${assetNames.updater}、${assetNames.updaterSha256}、${assetNames.updaterSig}、${assetNames.manifest}）`);

// 7) 可选：发布到 GitHub Release（幂等：已存在则更新说明并覆盖上传产物；应用内更新读取 releases/latest/download/latest.json）
let releaseUrl = `https://github.com/${REPO_SLUG}/releases/tag/v${version}`;
if (publish) {
  const auth = ensureGhAuth();
  if (!auth.ok) {
    fail(`${ghAuthHint()}\n或去掉 --publish 手动上传。`);
  }
  if (auth.source === 'keychain') console.log(`   gh 凭据：使用 macOS 钥匙串「${auth.service}」`);
  const defaultNotes = join(BUNDLE_DIR, 'RELEASE_NOTES.md');
  const notesPath = notesFileArg ?? (existsSync(defaultNotes) ? defaultNotes : null);
  const assets = releaseAssetPaths(version, process.arch).map((p) => join(ROOT, p));
  // 已有 Release 用 REST 查（gh release view 对草稿不可靠）：draft=false 表示已正式发布
  const existingRes = run('gh', ['api', `repos/${REPO_SLUG}/releases/tags/v${version}`], { net: true, timeoutMs: 30000, attempts: 3 });
  let existing = null;
  if (existingRes.status === 0) {
    try {
      existing = JSON.parse(existingRes.stdout);
    } catch {
      existing = null;
    }
  }
  if (!existing) {
    // 草稿不会出现在 tags 接口（404）：回退到发布列表按 tag 查，避免重复创建草稿
    const listRes = run('gh', ['api', `repos/${REPO_SLUG}/releases?per_page=50`], { net: true, timeoutMs: 30000, attempts: 3 });
    if (listRes.status === 0) {
      try {
        const matches = (JSON.parse(listRes.stdout) ?? []).filter((r) => r.tag_name === `v${version}`);
        matches.sort((a, b) => (b.assets?.length ?? 0) - (a.assets?.length ?? 0));
        existing = matches[0] ?? null;
      } catch {
        existing = null;
      }
    }
  }
  if (existing && existing.draft === false) {
    console.log(`⑥ GitHub Release v${version} 已正式发布，跳过重复上传（幂等保护：不覆盖合并后的 latest.json）`);
  } else {
    if (existing) {
      console.log(`⑥ 更新草稿 GitHub Release v${version} 的说明并覆盖上传 macOS 产物…`);
      const editArgs = ['release', 'edit', `v${version}`, '--repo', REPO_SLUG];
      if (!draft) editArgs.push('--draft=false', '--latest');
      if (notesPath) editArgs.push('--notes-file', notesPath);
      const edited = run('gh', editArgs, { net: true, timeoutMs: 60000, attempts: 3 });
      if (edited.status !== 0) fail(`更新 GitHub Release 失败：${(edited.stderr || edited.stdout).trim().slice(0, 400)}`);
    } else if (draft) {
      console.log(`⑥ 创建草稿 GitHub Release v${version}（--draft：不公开、不影响更新器）…`);
      const createArgs = ['release', 'create', `v${version}`, '--repo', REPO_SLUG, '--title', `Note v${version}`, '--draft'];
      if (notesPath) createArgs.push('--notes-file', notesPath);
      else createArgs.push('--notes', `Note v${version}`);
      const created = run('gh', createArgs, { net: true, timeoutMs: 60000, attempts: 3 });
      if (created.status !== 0) fail(`创建草稿 GitHub Release 失败：${(created.stderr || created.stdout).trim().slice(0, 400)}`);
    } else {
      console.log(`⑥ 创建 GitHub Release v${version}（Latest 正式版）…`);
      const createArgs = ['release', 'create', `v${version}`, '--repo', REPO_SLUG, '--title', `Note v${version}`, '--latest'];
      if (notesPath) createArgs.push('--notes-file', notesPath);
      else createArgs.push('--notes', `Note v${version}`);
      const created = run('gh', createArgs, { net: true, timeoutMs: 60000, attempts: 3 });
      if (created.status !== 0) fail(`创建 GitHub Release 失败：${(created.stderr || created.stdout).trim().slice(0, 400)}`);
    }
    const uploaded = run('gh', ['release', 'upload', `v${version}`, ...assets, '--repo', REPO_SLUG, '--clobber'], {
      net: true,
      timeoutMs: 300000,
      attempts: 2,
    });
    if (uploaded.status !== 0) fail(`上传 Release 产物失败：${(uploaded.stderr || uploaded.stdout).trim().slice(0, 400)}`);
    const urlMatch = /https:\/\/github\.com\/\S+\/releases\/tag\/\S+/.exec(`${uploaded.stdout}\n${uploaded.stderr}`);
    if (urlMatch) releaseUrl = urlMatch[0];
    if (draft) console.log(`⑦ macOS 产物已上传到草稿 Release v${version}：${releaseUrl}（未公开；由 pnpm release 的 windows / promote 阶段补齐 Windows 产物后转正）`);
    else console.log(`⑦ 已发布到 GitHub Release：${releaseUrl}`);
  }
}

console.log('\n发布完成 ✅');
console.log(`  校验：cd ${MACOS_STAGE_REL} && shasum -a 256 -c ${assetNames.dmgSha256}`);
console.log('  首次打开放行（未公证，macOS 15 起）：双击尝试打开 → 系统设置 → 隐私与安全性 → 仍要打开');
console.log('  若仍提示「已损坏」：sudo xattr -dr com.apple.quarantine /Applications/Note.app');
if (!publish) {
  console.log('  发布到 GitHub Release（应用内更新读取 releases/latest/download/latest.json，需设为 Latest 正式版）：');
  console.log(`    pnpm desktop:release --skip-build --publish`);
  console.log(
    `    # 等价手动命令：gh release upload v${version} ` +
      releaseAssetPaths(version, process.arch).join(' ') +
      ' --clobber',
  );
}
console.log('  更多说明：docs/release.md');