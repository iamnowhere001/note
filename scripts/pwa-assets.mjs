#!/usr/bin/env node
/**
 * 导出 Web 端 PWA 图标与 iOS 主屏启动图（M199-01）：依赖本机 rsvg-convert（librsvg）。
 * 用法：node scripts/pwa-assets.mjs
 * - icons/icon-192.png、icon-512.png：圆角主版（manifest `any`）
 * - icons/icon-maskable-192.png、icon-maskable-512.png、apple-touch-icon.png：满版方形（maskable 与 iOS 主屏）
 * - splash/apple-splash-<宽>x<高>[-dark].png：iOS / iPadOS 竖屏启动图，浅 / 深两套（背景对齐 index.html 首帧底色）
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LOGO = join(ROOT, 'docs/design/logo');
const ICONS = join(ROOT, 'apps/web/public/icons');
const SPLASH = join(ROOT, 'apps/web/public/splash');

const rsvg = (svgPath, size, out) =>
  execFileSync('rsvg-convert', ['-w', String(size), '-h', String(size), svgPath, '-o', out]);

/** [css 宽, css 高, 像素比]：iPhone 与 iPad 竖屏（覆盖 iPhone 8 / SE 至 17 代与 Pro Max、iPad mini 至 13 寸 Pro） */
const DEVICES = [
  [440, 956, 3],
  [430, 932, 3],
  [428, 926, 3],
  [420, 912, 3],
  [414, 896, 3],
  [414, 896, 2],
  [402, 874, 3],
  [393, 852, 3],
  [390, 844, 3],
  [375, 812, 3],
  [414, 736, 3],
  [375, 667, 2],
  [320, 568, 2],
  [1024, 1366, 2],
  [1032, 1376, 2],
  [834, 1210, 2],
  [834, 1194, 2],
  [820, 1180, 2],
  [834, 1112, 2],
  [810, 1080, 2],
  [768, 1024, 2],
  [744, 1133, 2],
];
/** 启动图背景：与 index.html 首帧底色一致（浅纸 / 墨底） */
const BACKGROUND = { light: '#FAF8F3', dark: '#141210' };
/** 居中标识高度占屏宽的比例（按像素算，与像素比无关） */
const MARK_RATIO = 0.17;

function svgInner(path) {
  const src = readFileSync(path, 'utf8');
  return src.slice(src.indexOf('>') + 1, src.lastIndexOf('</svg>'));
}

function exportIcons() {
  mkdirSync(ICONS, { recursive: true });
  const rounded = join(LOGO, 'note-logo-icon.svg');
  const square = join(LOGO, 'note-logo-icon-square.svg');
  rsvg(rounded, 192, join(ICONS, 'icon-192.png'));
  rsvg(rounded, 512, join(ICONS, 'icon-512.png'));
  rsvg(square, 192, join(ICONS, 'icon-maskable-192.png'));
  rsvg(square, 512, join(ICONS, 'icon-maskable-512.png'));
  rsvg(square, 180, join(ICONS, 'apple-touch-icon.png'));
}

function exportSplash() {
  rmSync(SPLASH, { recursive: true, force: true });
  mkdirSync(SPLASH, { recursive: true });
  const mark = svgInner(join(LOGO, 'note-logo-mark.svg'));
  const markInverse = svgInner(join(LOGO, 'note-logo-mark-inverse.svg'));
  for (const [cssWidth, cssHeight, dpr] of DEVICES) {
    const width = cssWidth * dpr;
    const height = cssHeight * dpr;
    const markHeight = Math.round(width * MARK_RATIO);
    const markWidth = Math.round((markHeight * 296) / 320);
    const x = Math.round((width - markWidth) / 2);
    const y = Math.round((height - markHeight) / 2);
    for (const dark of [false, true]) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="${dark ? BACKGROUND.dark : BACKGROUND.light}"/><svg x="${x}" y="${y}" width="${markWidth}" height="${markHeight}" viewBox="112 94 296 320">${dark ? markInverse : mark}</svg></svg>`;
      const svgPath = join(SPLASH, 'tmp.svg');
      writeFileSync(svgPath, svg);
      execFileSync('rsvg-convert', [
        '-w',
        String(width),
        '-h',
        String(height),
        svgPath,
        '-o',
        join(SPLASH, `apple-splash-${width}x${height}${dark ? '-dark' : ''}.png`),
      ]);
    }
    rmSync(join(SPLASH, 'tmp.svg'), { force: true });
  }
}

exportIcons();
exportSplash();
console.log(
  `PWA assets exported: icons → apps/web/public/icons, splash → apps/web/public/splash (${DEVICES.length * 2} PNG)`,
);
