import { describe, expect, it } from 'vitest';
import {
  MAX_ORIG_BYTES,
  MAX_THUMB_BYTES,
  fitDimensions,
  isAllowedImageMime,
  sha256Hex,
  sniffImageMime,
  validateImageBytes,
} from './attachment-format.ts';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const GIF = new TextEncoder().encode('GIF89a......');
const WEBP = new Uint8Array([...new TextEncoder().encode('RIFF'), 0, 0, 0, 0, ...new TextEncoder().encode('WEBP')]);
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');

describe('图片附件格式校验与缩放', () => {
  it('按魔数识别 JPEG / PNG / WebP / GIF，拒绝 SVG 与未知内容', () => {
    expect(sniffImageMime(PNG)).toBe('image/png');
    expect(sniffImageMime(JPEG)).toBe('image/jpeg');
    expect(sniffImageMime(GIF)).toBe('image/gif');
    expect(sniffImageMime(WEBP)).toBe('image/webp');
    expect(sniffImageMime(SVG)).toBeNull();
    expect(sniffImageMime(new Uint8Array())).toBeNull();
    expect(isAllowedImageMime('image/svg+xml')).toBe(false);
    expect(isAllowedImageMime('image/webp')).toBe(true);
  });

  it('校验空文件、大小上限、MIME 声明与文件头一致', () => {
    expect(validateImageBytes(new Uint8Array(), 'image/png')).toEqual({ ok: false, reason: 'empty' });
    expect(validateImageBytes(SVG, 'image/svg+xml')).toEqual({ ok: false, reason: 'unsupported' });
    expect(validateImageBytes(PNG, 'image/jpeg')).toEqual({ ok: false, reason: 'mime_mismatch' });
    expect(validateImageBytes(PNG, 'image/png')).toEqual({ ok: true, mime: 'image/png' });
    const big = new Uint8Array(MAX_ORIG_BYTES + 1);
    big.set(PNG);
    expect(validateImageBytes(big, 'image/png')).toEqual({ ok: false, reason: 'too_large' });
    const bigThumb = new Uint8Array(MAX_THUMB_BYTES + 1);
    bigThumb.set(PNG);
    expect(validateImageBytes(bigThumb, 'image/png', 'thumb')).toEqual({ ok: false, reason: 'too_large' });
  });

  it('长边缩放：大图缩到 2560 / 480，小图不放大', () => {
    expect(fitDimensions(4000, 3000, 2560)).toEqual({ width: 2560, height: 1920 });
    expect(fitDimensions(3000, 4000, 2560)).toEqual({ width: 1920, height: 2560 });
    expect(fitDimensions(800, 600, 2560)).toEqual({ width: 800, height: 600 });
    expect(fitDimensions(1200, 800, 480)).toEqual({ width: 480, height: 320 });
    expect(fitDimensions(100, 50, 480)).toEqual({ width: 100, height: 50 });
  });

  it('SHA-256 输出 64 位小写十六进制', async () => {
    const sha = await sha256Hex(new TextEncoder().encode('abc'));
    expect(sha).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});
