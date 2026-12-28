import { describe, expect, it } from 'vitest';
import { resolveDocsKey, type DocsKeyInput } from './keys.ts';

function key(k: string, mods: Partial<DocsKeyInput> = {}): DocsKeyInput {
  return { key: k, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...mods };
}

describe('文档内快捷键意图（M68-02）', () => {
  it('阅读态按 E 进入编辑，带修饰键不触发', () => {
    expect(resolveDocsKey(key('e'), { reading: true, editing: false })).toBe('edit');
    expect(resolveDocsKey(key('e', { shiftKey: true }), { reading: true, editing: false })).toBeNull();
    expect(resolveDocsKey(key('e'), { reading: false, editing: true })).toBeNull();
    expect(resolveDocsKey(key('e', { metaKey: true }), { reading: false, editing: true })).toBe('inline-code');
  });

  it('⌘Enter 完成编辑，⌘. 与 Ctrl+Shift+Enter 切换专注（编辑/阅读均可）', () => {
    expect(resolveDocsKey(key('Enter', { metaKey: true }), { reading: false, editing: true })).toBe('finish-edit');
    expect(resolveDocsKey(key('.', { metaKey: true }), { reading: false, editing: true })).toBe('focus-mode');
    expect(resolveDocsKey(key('.', { metaKey: true }), { reading: true, editing: false })).toBe('focus-mode');
    expect(resolveDocsKey(key('Enter', { ctrlKey: true, shiftKey: true }), { reading: false, editing: false })).toBe('focus-mode');
  });

  it('打字机 ⌃⌘T 与段落聚焦 ⌘⇧F 仅编辑态生效', () => {
    expect(resolveDocsKey(key('t', { ctrlKey: true, metaKey: true }), { reading: false, editing: true })).toBe('typewriter');
    expect(resolveDocsKey(key('t', { ctrlKey: true, metaKey: true }), { reading: true, editing: false })).toBeNull();
    expect(resolveDocsKey(key('F', { metaKey: true, shiftKey: true }), { reading: false, editing: true })).toBe('paragraph-focus');
    expect(resolveDocsKey(key('F', { metaKey: true, shiftKey: true }), { reading: true, editing: false })).toBeNull();
  });

  it('查找/替换/链接/行内格式只在编辑态拦截', () => {
    const editing = { reading: false, editing: true };
    expect(resolveDocsKey(key('f', { metaKey: true }), editing)).toBe('find');
    expect(resolveDocsKey(key('f', { metaKey: true, altKey: true }), editing)).toBe('replace');
    expect(resolveDocsKey(key('k', { metaKey: true }), editing)).toBe('link');
    expect(resolveDocsKey(key('k', { metaKey: true }), { reading: true, editing: false })).toBeNull();
    expect(resolveDocsKey(key('b', { metaKey: true }), editing)).toBe('bold');
    expect(resolveDocsKey(key('i', { metaKey: true }), editing)).toBe('italic');
  });

  it('对齐快捷键 ⌘⇧L / E / R / J 仅编辑态生效，带 Alt 不触发', () => {
    const editing = { reading: false, editing: true };
    expect(resolveDocsKey(key('L', { metaKey: true, shiftKey: true }), editing)).toBe('align-left');
    expect(resolveDocsKey(key('E', { metaKey: true, shiftKey: true }), editing)).toBe('align-center');
    expect(resolveDocsKey(key('R', { metaKey: true, shiftKey: true }), editing)).toBe('align-right');
    expect(resolveDocsKey(key('J', { metaKey: true, shiftKey: true }), editing)).toBe('align-justify');
    expect(resolveDocsKey(key('e', { ctrlKey: true, shiftKey: true }), editing)).toBe('align-center');
    expect(resolveDocsKey(key('e', { metaKey: true, shiftKey: true, altKey: true }), editing)).toBeNull();
    expect(resolveDocsKey(key('e', { metaKey: true, shiftKey: true }), { reading: true, editing: false })).toBeNull();
  });

  it('IME 组合输入期间全部让出；浮层打开时仅 Esc', () => {
    expect(resolveDocsKey(key('e', { composing: true }), { reading: true, editing: false })).toBeNull();
    expect(resolveDocsKey(key('enter', { metaKey: true, composing: true }), { reading: false, editing: true })).toBeNull();
    expect(resolveDocsKey(key('f', { metaKey: true }), { reading: false, editing: true, overlayOpen: true })).toBeNull();
    expect(resolveDocsKey(key('Escape'), { reading: false, editing: true, overlayOpen: true })).toBe('escape');
  });

  it('⌘J / Ctrl+J 仅知识库页聚焦库内搜索；带 Shift/Alt、浮层打开或文档页均不触发', () => {
    const kbPage = { reading: false, editing: false, kbPage: true };
    expect(resolveDocsKey(key('j', { metaKey: true }), kbPage)).toBe('kb-search');
    expect(resolveDocsKey(key('j', { ctrlKey: true }), kbPage)).toBe('kb-search');
    expect(resolveDocsKey(key('j', { metaKey: true, shiftKey: true }), kbPage)).toBeNull();
    expect(resolveDocsKey(key('j', { metaKey: true, altKey: true }), kbPage)).toBeNull();
    expect(resolveDocsKey(key('j', { metaKey: true }), { ...kbPage, overlayOpen: true })).toBeNull();
    expect(resolveDocsKey(key('j', { metaKey: true }), { reading: true, editing: false })).toBeNull();
    expect(resolveDocsKey(key('j', { metaKey: true }), { reading: false, editing: true })).toBeNull();
    expect(resolveDocsKey(key('j'), kbPage)).toBeNull();
  });
});
