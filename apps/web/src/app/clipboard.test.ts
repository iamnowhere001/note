import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText, readClipboardText } from './clipboard.ts';

interface FakeArea {
  value: string;
  style: Record<string, string>;
  attrs: Map<string, string>;
  setAttribute: (name: string, value: string) => void;
  select: () => void;
  remove: () => void;
}

function fakeDocument(execResult = true) {
  const created: FakeArea[] = [];
  const removed: FakeArea[] = [];
  const createElement = vi.fn(() => {
    const area: FakeArea = {
      value: '',
      style: {},
      attrs: new Map(),
      setAttribute: (name, value) => void area.attrs.set(name, value),
      select: vi.fn(),
      remove: vi.fn(() => void removed.push(area)),
    };
    created.push(area);
    return area;
  });
  const appendChild = vi.fn();
  const execCommand = vi.fn(() => execResult);
  return { doc: { createElement, body: { appendChild }, execCommand }, created, removed, appendChild, execCommand };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('剪贴板写入', () => {
  it('Clipboard API 可用时优先写入并返回 true', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await expect(copyText('正文')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('正文');
  });

  it('Clipboard API 缺失或被拒时退回隐藏 textarea + execCommand，用完移除', async () => {
    const fake = fakeDocument(true);
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn(async () => Promise.reject(new Error('denied'))) } });
    vi.stubGlobal('document', fake.doc);
    await expect(copyText('回退正文')).resolves.toBe(true);
    expect(fake.doc.createElement).toHaveBeenCalledWith('textarea');
    expect(fake.created[0]!.value).toBe('回退正文');
    expect(fake.created[0]!.attrs.get('readonly')).toBe('');
    expect(fake.doc.execCommand).toHaveBeenCalledWith('copy');
    expect(fake.removed).toHaveLength(1);
  });

  it('没有 Clipboard API 时也走回退；回退失败返回 false', async () => {
    const fake = fakeDocument(false);
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('document', fake.doc);
    await expect(copyText('x')).resolves.toBe(false);
    expect(fake.removed).toHaveLength(1);
  });

  it('既无 Clipboard API 也无 document 时返回 false 不抛出', async () => {
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('document', undefined);
    await expect(copyText('x')).resolves.toBe(false);
  });
});

describe('剪贴板读取（M197-01）', () => {
  it('Clipboard API 可用时读取文本', async () => {
    vi.stubGlobal('navigator', { clipboard: { readText: vi.fn(async () => 'note_pair_abc') } });
    await expect(readClipboardText()).resolves.toBe('note_pair_abc');
  });

  it('API 缺失或权限被拒时返回 null，不抛出', async () => {
    vi.stubGlobal('navigator', {});
    await expect(readClipboardText()).resolves.toBeNull();
    vi.stubGlobal('navigator', { clipboard: { readText: vi.fn(async () => Promise.reject(new Error('denied'))) } });
    await expect(readClipboardText()).resolves.toBeNull();
  });
});
