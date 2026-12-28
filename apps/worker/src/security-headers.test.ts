import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { makeHarness } from './test/harness.ts';

const WEB = resolve(fileURLToPath(new URL('../../web/', import.meta.url)));

describe('安全响应头与 CSP（体检 P1）', () => {
  it('Worker 直出的 API / 页面 / 重定向带基础安全头，页面保留各自 CSP', async () => {
    const h = await makeHarness();
    const health = await h.request('/api/v1/health');
    expect(health.headers.get('x-content-type-options')).toBe('nosniff');
    expect(health.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(health.headers.get('x-frame-options')).toBe('DENY');
    expect(health.headers.get('permissions-policy')).toContain('camera=()');

    const root = await h.request('/');
    expect(root.status).toBe(302);
    expect(root.headers.get('x-content-type-options')).toBe('nosniff');

    const setup = await h.request('/setup');
    expect(setup.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(setup.headers.get('x-frame-options')).toBe('DENY');

    const pair = await h.request('/pair');
    expect(pair.headers.get('content-security-policy')).toContain('nonce-');
    expect(pair.headers.get('referrer-policy')).toBe('no-referrer');
  });

  it('Web 静态资源 _headers 配置 CSP 与安全头；index.html 无内联脚本并外链 theme-init.js', () => {
    const headers = readFileSync(resolve(WEB, 'public/_headers'), 'utf8');
    expect(headers).toContain('Content-Security-Policy:');
    expect(headers).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(headers).not.toMatch(/script-src[^;\n]*'unsafe-inline'/);
    expect(headers).toContain("frame-ancestors 'none'");
    expect(headers).toContain('X-Content-Type-Options: nosniff');
    expect(headers).toContain('X-Frame-Options: DENY');
    expect(headers).toContain('Strict-Transport-Security:');

    const html = readFileSync(resolve(WEB, 'index.html'), 'utf8');
    expect(html).toContain('<script src="/theme-init.js"></script>');
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
    const theme = readFileSync(resolve(WEB, 'public/theme-init.js'), 'utf8');
    expect(theme).toContain("localStorage.getItem('note.theme')");
  });
});
