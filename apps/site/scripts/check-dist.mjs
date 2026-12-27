#!/usr/bin/env node
/**
 * 官网产物守卫：检查静态边界、锚点、外链、体积、图片与 CSP，并把内联脚本哈希写入 dist/_headers。
 * 任一硬指标失败时以非 0 退出。
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const dist = resolve(scriptDir, '../dist');
const errors = [];
const notes = [];
const fail = (message) => errors.push(message);
const kb = (bytes) => `${(bytes / 1024).toFixed(1)}KB`;

const required = ['index.html', '404.html', 'favicon.svg', 'apple-touch-icon.png', 'og.png', 'robots.txt', 'sitemap.xml', '_headers'];
for (const file of required) {
  if (!existsSync(join(dist, file))) fail(`缺少 dist/${file}`);
}
if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exit(1);
}

const html = readFileSync(join(dist, 'index.html'), 'utf8');
const html404 = readFileSync(join(dist, '404.html'), 'utf8');
const astroDir = join(dist, '_astro');
const astroFiles = readdirSync(astroDir);
const cssFiles = astroFiles.filter((name) => name.endsWith('.css'));
const jsFiles = astroFiles.filter((name) => name.endsWith('.js'));
const avifFiles = astroFiles.filter((name) => name.endsWith('.avif'));
const cssText = cssFiles.map((name) => readFileSync(join(astroDir, name), 'utf8')).join('\n');
const jsText = jsFiles.map((name) => readFileSync(join(astroDir, name), 'utf8')).join('\n');

// 1) 纯静态边界：资源只允许站内路径；CSS 不允许远程 url/@import
const resourcePatterns = [
  /<script[^>]*\bsrc="([^"]+)"/g,
  /<img[^>]*\bsrc="([^"]+)"/g,
];
for (const match of html.matchAll(/<link\b[^>]*>/g)) {
  const tag = match[0];
  const rel = /\brel="([^"]+)"/.exec(tag)?.[1] ?? '';
  if (!/(stylesheet|preload|modulepreload|icon)/.test(rel)) continue;
  const url = /\bhref="([^"]+)"/.exec(tag)?.[1];
  if (url && !url.startsWith('/')) fail(`站外 link 资源: ${url}`);
}
for (const match of html.matchAll(/<source[^>]*\bsrcset="([^"]+)"/g)) {
  for (const part of match[1].split(',')) {
    const url = part.trim().split(/\s+/)[0];
    if (url && !url.startsWith('/')) fail(`站外图片源: ${url}`);
  }
}
for (const match of html.matchAll(/<img[^>]*\bsrcset="([^"]+)"/g)) {
  for (const part of match[1].split(',')) {
    const url = part.trim().split(/\s+/)[0];
    if (url && !url.startsWith('/')) fail(`站外图片源: ${url}`);
  }
}
for (const pattern of resourcePatterns) {
  for (const match of html.matchAll(pattern)) {
    const url = match[1];
    if (!url || url.startsWith('/') || url.startsWith('#')) continue;
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('//')) {
      fail(`站外资源引用: ${url}`);
    }
  }
}
if (/url\(\s*['"]?https?:/i.test(cssText)) fail('CSS 中存在站外 url()');
if (/@import\b/i.test(cssText)) fail('CSS 中存在 @import');
if (/fonts\.googleapis|google-analytics|googletagmanager|plausible\.io|umami|cloudflareinsights/i.test(html)) {
  fail('HTML 出现了第三方统计或字体域名');
}

// 2) 站内锚点都必须在页面里有对应 id
const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
const anchorProblems = new Set();
for (const match of html.matchAll(/href="#([^"]+)"/g)) {
  if (!ids.has(match[1])) anchorProblems.add(match[1]);
}
if (anchorProblems.size > 0) fail(`页内锚点缺少目标 id: ${[...anchorProblems].join(', ')}`);

// 3) 外链规则：target=_blank 必须带 noopener noreferrer；https 链接都应在新窗口打开
for (const match of html.matchAll(/<a\b[^>]*>/g)) {
  const tag = match[0];
  const href = /\bhref="([^"]+)"/.exec(tag)?.[1] ?? '';
  const target = /\btarget="([^"]+)"/.exec(tag)?.[1] ?? '';
  const rel = /\brel="([^"]+)"/.exec(tag)?.[1] ?? '';
  if (target === '_blank' && !(rel.includes('noopener') && rel.includes('noreferrer'))) {
    fail(`外链缺少 rel="noopener noreferrer": ${href}`);
  }
  if (href.startsWith('https://') && target !== '_blank') fail(`站外链接未在新窗口打开: ${href}`);
}

// 4) 文案红线
if (html.includes('开源')) fail('页面出现了“开源”（仓库暂无 LICENSE）');

// 5) 图片可访问性与性能
const imgTags = [...html.matchAll(/<img\b[^>]*>/g)].map((match) => match[0]);
if (imgTags.length === 0) fail('页面没有图片');
const rasterImgs = imgTags.filter((tag) => !/\bsrc="[^"]+\.svg"/.test(tag));
for (const tag of imgTags) {
  if (!/\balt="[^"]+"/.test(tag)) fail(`图片缺少有意义的 alt: ${tag.slice(0, 80)}`);
  if (!/\bwidth="\d+"/.test(tag) || !/\bheight="\d+"/.test(tag)) {
    fail(`图片缺少 width/height: ${tag.slice(0, 80)}`);
  }
  if (!/\bsrc="[^"]+\.svg"/.test(tag) && (!/\bsrcset="/.test(tag) || !/\bsizes="/.test(tag))) {
    fail(`位图缺少 srcset/sizes: ${tag.slice(0, 80)}`);
  }
}
if (!rasterImgs.some((tag) => /\bloading="eager"[^>]*\bfetchpriority="high"/.test(tag))) {
  fail('首屏主图未设置 loading=eager + fetchpriority=high');
}
const eagerImgs = rasterImgs.filter((tag) => tag.includes('loading="eager"'));
if (eagerImgs.length !== 1) fail(`应只有一张 eager 位图，实际 ${eagerImgs.length} 张`);
if (!avifFiles.some((name) => name.startsWith('hero.'))) fail('缺少 hero 的 AVIF 输出');
const maxAvif = Math.max(...avifFiles.map((name) => statSync(join(astroDir, name)).size), 0);
if (maxAvif > 180 * 1024) fail(`最大 AVIF 超过 180KB: ${kb(maxAvif)}`);

// 6) 唯一客户端脚本 & 内联脚本哈希
const scriptTags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
const inlineScripts = scriptTags.filter((match) => !/\bsrc=/.test(match[1]));
const executableScripts = inlineScripts.filter((match) => !/type="application\/ld\+json"/.test(match[1]));
if (executableScripts.length + jsFiles.length !== 1) {
  fail(`客户端脚本应只有 1 个，实际 ${executableScripts.length + jsFiles.length} 个`);
}
const hashes = inlineScripts.map((match) => {
  const digest = createHash('sha256').update(match[2], 'utf8').digest('base64');
  return `'sha256-${digest}'`;
});

// 7) dist/_headers：写入内联脚本哈希，保持 CSP 严格
const headersPath = join(dist, '_headers');
const headersOriginal = readFileSync(headersPath, 'utf8');
const scriptSrc = ["'self'", ...hashes].join(' ');
const headersUpdated = headersOriginal.replace(/script-src [^;]+/, `script-src ${scriptSrc}`);
if (!headersUpdated.includes(`script-src ${scriptSrc}`)) fail('CSP 写入内联脚本哈希失败');
for (const requiredDirective of ["default-src 'self'", "object-src 'none'", "frame-ancestors 'none'", "base-uri 'self'"]) {
  if (!headersUpdated.includes(requiredDirective)) fail(`CSP 缺少 ${requiredDirective}`);
}
writeFileSync(headersPath, headersUpdated, 'utf8');

// 8) 体积预算（gzip 后）
const gzipSize = (text) => gzipSync(Buffer.from(text, 'utf8'), { level: 9 }).length;
const htmlGz = gzipSize(html);
const cssGz = gzipSize(cssText);
const jsGz = gzipSize(executableScripts.map((match) => match[2]).join('\n') + '\n' + jsText);
const totalGz = htmlGz + cssGz + jsGz;
if (totalGz > 120 * 1024) fail(`首屏 HTML+CSS+JS 超过 120KB: ${kb(totalGz)}`);
if (jsGz > 25 * 1024) fail(`JS 超过 25KB: ${kb(jsGz)}`);

// 9) robots / sitemap / canonical 基本形态
const robots = readFileSync(join(dist, 'robots.txt'), 'utf8');
const sitemap = readFileSync(join(dist, 'sitemap.xml'), 'utf8');
if (!robots.includes('Sitemap:')) fail('robots.txt 缺少 Sitemap 行');
if (!sitemap.includes('<urlset') || !sitemap.includes('<loc>')) fail('sitemap.xml 形态不完整');
const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1] ?? '';
if (!canonical.startsWith('https://')) {
  notes.push(`canonical 仍为占位地址（${canonical || '缺失'}）；生产构建请传 SITE_URL=https://<your-domain>`);
}
if (html404.length < 1000) fail('404.html 内容异常');

notes.push(`gzip HTML ${kb(htmlGz)} + CSS ${kb(cssGz)} + JS ${kb(jsGz)} = ${kb(totalGz)}（预算 120KB）`);
notes.push(`最大 AVIF ${kb(maxAvif)}（预算 180KB）；图片 ${imgTags.length} 张；CSS ${cssFiles.length} 个`);
notes.push(`内联脚本哈希 ${hashes.length} 个已写入 dist/_headers`);

if (errors.length > 0) {
  console.error('check-dist 失败:');
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}
for (const note of notes) console.log(`✓ ${note}`);
console.log('✓ check-dist 通过');