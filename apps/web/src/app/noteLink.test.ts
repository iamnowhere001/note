import { afterEach, describe, expect, it, vi } from 'vitest';
import { noteShareLink } from './noteLink.ts';
import { noteLink } from './tauri.ts';
import { resetRuntimeCache } from './runtime.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  resetRuntimeCache();
});

function stubEnv(platform: string, serverBase: string | null, href?: { origin: string; pathname: string }) {
  vi.stubGlobal('document', { documentElement: { dataset: platform ? { platform } : {} } });
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => (key === 'note.serverBase' ? serverBase : null),
    setItem: () => undefined,
    removeItem: () => undefined,
  });
  if (href) vi.stubGlobal('location', href);
}

describe('卡片分享链接（M200-01）', () => {
  it('优先使用同步服务地址，去掉尾斜杠并拼 #/note/<id>', () => {
    expect(noteShareLink('abc-1', { serverBase: 'https://note.example.com/' })).toBe(
      'https://note.example.com/#/note/abc-1',
    );
    expect(noteShareLink('abc-1', { serverBase: 'https://example.com/note///' })).toBe(
      'https://example.com/note#/note/abc-1',
    );
  });

  it('没有服务地址时退回 Web 同源地址；编码笔记 id', () => {
    expect(noteShareLink('a/b c', { webBase: 'https://web.example.com/app' })).toBe(
      'https://web.example.com/app#/note/a%2Fb%20c',
    );
  });

  it('非 http(s) 地址（tauri://、javascript:）不会被当作分享基址', () => {
    expect(noteShareLink('n1', { serverBase: 'tauri://localhost', webBase: 'javascript:alert(1)' })).toBe('#/note/n1');
  });

  it('两端都没有可用基址时回退为应用内 hash，不再生成 note:// 深链', () => {
    expect(noteShareLink('n1')).toBe('#/note/n1');
    expect(noteShareLink('n1', { serverBase: '  ', webBase: null })).toBe('#/note/n1');
  });

  it('桌面 / Android 壳用同步服务地址生成 https 链接并忽略 tauri 源；Web 用同源地址', () => {
    stubEnv('macos', 'https://sync.example.com/', { origin: 'tauri://localhost', pathname: '/' });
    expect(noteLink('n1')).toBe('https://sync.example.com/#/note/n1');

    resetRuntimeCache();
    stubEnv('android', null, { origin: 'http://tauri.localhost', pathname: '/' });
    expect(noteLink('n1')).toBe('#/note/n1');

    resetRuntimeCache();
    stubEnv('', null, { origin: 'https://web.example.com', pathname: '/app' });
    expect(noteLink('n1')).toBe('https://web.example.com/app#/note/n1');
  });
});
