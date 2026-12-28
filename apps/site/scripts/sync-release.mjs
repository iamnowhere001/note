#!/usr/bin/env node
/**
 * 发版后同步官网 Release 数据：pnpm --filter @note/site release:sync [--tag v0.2.1]。
 * 只读取本地 CHANGELOG 与 GitHub Release；官网构建本身不请求网络。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(scriptDir, '../../..');
const releaseFile = join(root, 'apps/site/src/data/releases.json');
const rootPackage = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const args = process.argv.slice(2);
const tagArg = args.indexOf('--tag');
const tag = tagArg >= 0 && args[tagArg + 1] ? args[tagArg + 1] : `v${rootPackage.version}`;
const version = tag.replace(/^v/, '');
const repo = 'iamnowhere001/note';
const deployUrl = 'https://deploy.workers.cloudflare.com/?url=https://github.com/iamnowhere001/note';

function assertHttps(value, name) {
  if (typeof value !== 'string' || !value.startsWith('https://')) throw new Error(`${name} 必须是 https:// 链接`);
  return value;
}

function readExisting() {
  try {
    return JSON.parse(readFileSync(releaseFile, 'utf8'));
  } catch {
    return null;
  }
}

function highlightsFromChangelog(target) {
  const changelog = readFileSync(join(root, 'CHANGELOG.md'), 'utf8');
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex((line) => line.startsWith(`## [${target}]`));
  if (start < 0) return [];
  const out = [];
  for (let i = start + 1; i < lines.length && !lines[i].startsWith('## ['); i += 1) {
    const match = lines[i].match(/^- \*\*(.+?)\*\*/);
    if (!match) continue;
    const text = match[1].replace(/：.*$/, '').replace(/（.*?）/g, '').trim();
    if (text && !out.includes(text.slice(0, 48))) out.push(text.slice(0, 48));
    if (out.length === 3) break;
  }
  return out;
}

async function main() {
  const headers = { 'User-Agent': 'note-site-release-sync', Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/tags/${encodeURIComponent(tag)}`, { headers });
  if (!res.ok) throw new Error(`GitHub Release ${tag} 请求失败：HTTP ${res.status}`);
  const release = await res.json();
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const pick = (pattern) => assets.find((asset) => pattern.test(asset.name));
  // 发布资产规范名：note-<version>-macos-<arch>.dmg(.sha256) / note-<version>-windows-x64-setup.exe(.sha256)
  const mac = pick(/^note-.*-macos-.*\.dmg$/i);
  const win = pick(/^note-.*-windows-.*-setup\.exe$/i);
  const sumsMac = pick(/^note-.*-macos-.*\.dmg\.sha256$/i);
  const sumsWin = pick(/^note-.*-windows-.*-setup\.exe\.sha256$/i);
  if (!mac || !win || !sumsMac || !sumsWin) throw new Error(`Release ${tag} 缺少规范命名的桌面安装包或 .sha256 校验文件`);
  const previous = readExisting();
  const preserved = previous?.version === version && Array.isArray(previous.highlights) && previous.highlights.length > 0
    ? previous.highlights.slice(0, 3)
    : highlightsFromChangelog(version);
  const highlights = preserved.length > 0 ? preserved : ['发布了一个新版本，具体变化见更新日志。'];
  const data = {
    version,
    date: String(release.published_at || '').slice(0, 10),
    highlights,
    downloads: { macos: assertHttps(mac.browser_download_url, 'macOS 下载地址'), windows: assertHttps(win.browser_download_url, 'Windows 下载地址') },
    checksums: { macos: assertHttps(sumsMac.browser_download_url, 'macOS 校验文件'), windows: assertHttps(sumsWin.browser_download_url, 'Windows 校验文件') },
    releaseUrl: assertHttps(release.html_url, 'Release 页面'),
    deployUrl,
  };
  if (!/^\d+\.\d+\.\d+$/.test(data.version)) throw new Error(`版本号不合法：${data.version}`);
  writeFileSync(releaseFile, `${JSON.stringify(data, null, 2)}\n`);
  console.info(`SYNCED releases.json ${data.version} (${data.date}) · ${data.highlights.length} highlights`);
}

await main();