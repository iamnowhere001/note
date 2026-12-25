import { describe, expect, it } from 'vitest';
import {
  decidePaste,
  handleCopyEvent,
  handlePasteEvent,
  insertTextAtSelection,
  isFormFieldTarget,
  pasteNoticeLines,
  readClipboardPaste,
  type InsertTarget,
} from './pasteController.ts';

function fakeEvent(data: Record<string, string>, shiftKey = false) {
  return {
    shiftKey,
    clipboardData: { getData: (type: string) => data[type] ?? '' },
  };
}

describe('粘贴决策', () => {
  it('标题输入框等表单控件内的粘贴/拖拽交由原生行为，不被编辑器劫持', () => {
    expect(isFormFieldTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isFormFieldTarget({ tagName: 'textarea' })).toBe(true);
    expect(isFormFieldTarget({ tagName: 'div' })).toBe(false);
    expect(isFormFieldTarget(null)).toBe(false);
  });

  it('⌘V：富文本 HTML 转 Markdown 并回传丢弃图片提示', () => {
    const decision = decidePaste({
      html: '<h2>小节</h2><p><strong>重点</strong><img src="https://evil/x.png"></p>',
      text: '小节\n重点',
    });
    expect(decision).toEqual({
      action: 'insert',
      mode: 'html',
      text: '## 小节\n\n**重点**',
      notices: ['images-dropped'],
      droppedImages: 1,
    });
  });

  it('⌘⇧V：强制纯文本，忽略 HTML，CRLF 归一', () => {
    const decision = decidePaste({ html: '<p><strong>粗</strong></p>', text: '原文  \r\n第二行', forcePlain: true });
    expect(decision).toEqual({
      action: 'insert',
      mode: 'plain',
      text: '原文\n第二行',
      notices: [],
      droppedImages: 0,
    });
  });

  it('代码块内粘贴按纯文本，不解析 HTML 不提示', () => {
    const decision = decidePaste({ html: '<p><b>x</b></p><img src="https://e/a.png">', text: 'const a = 1;\r\n', inCodeBlock: true });
    expect(decision.mode).toBe('plain');
    expect(decision.text).toBe('const a = 1;\n');
    expect(decision.notices).toEqual([]);
  });

  it('剪贴板只有纯文本时回退纯文本；坏事件对象不抛异常', () => {
    expect(decidePaste({ html: '', text: '只有文字' }).mode).toBe('plain');
    expect(readClipboardPaste({ clipboardData: null })).toEqual({ html: '', text: '' });
    expect(
      readClipboardPaste({
        clipboardData: {
          getData: () => {
            throw new Error('blocked');
          },
        },
      }),
    ).toEqual({ html: '', text: '' });
  });

  it('事件入口：shiftKey 走纯文本，inCodeBlock 走纯文本，并触发 onNotice', () => {
    const rich = fakeEvent({ 'text/html': '<table><tr><td colspan="2">x</td></tr></table>', 'text/plain': 'x' });
    const seen: string[][] = [];
    const decision = handlePasteEvent(rich, { onNotice: (notices) => seen.push([...notices]) });
    expect(decision.notices).toContain('tables-degraded');
    expect(seen).toEqual([['tables-degraded']]);
    const shifted = handlePasteEvent(fakeEvent({ 'text/html': '<p><b>粗</b></p>', 'text/plain': '粗' }, true));
    expect(shifted.mode).toBe('plain');
    const inCode = handlePasteEvent(fakeEvent({ 'text/html': '<p><b>粗</b></p>', 'text/plain': 'a + b' }), { inCodeBlock: true });
    expect(inCode.text).toBe('a + b');
    const plain = handlePasteEvent(fakeEvent({ 'text/plain': 'no html' }));
    expect(plain.mode).toBe('plain');
    expect(plain.text).toBe('no html');
  });
});

describe('粘贴提示文案', () => {
  it('各降级提示映射为可读行内文案', () => {
    expect(pasteNoticeLines(['html-too-large'])).toEqual(['内容过大，已按纯文本粘贴']);
    expect(pasteNoticeLines(['html-too-complex'])).toEqual(['格式过于复杂，已按纯文本粘贴']);
    expect(pasteNoticeLines(['text-truncated'])).toEqual(['内容过长，已截断到 1MB 以内']);
    expect(pasteNoticeLines(['tables-degraded'])).toEqual(['复杂表格已降级为纯文本']);
    expect(pasteNoticeLines(['images-dropped'], 3)).toEqual(['已丢弃 3 张外部图片']);
    expect(pasteNoticeLines([])).toEqual([]);
  });
});

describe('复制事件适配', () => {
  it('handleCopyEvent 写出 plain/html/note+doc 三个 MIME', () => {
    const written: Record<string, string> = {};
    let prevented = false;
    const ok = handleCopyEvent(
      {
        clipboardData: { setData: (type, data) => void (written[type] = data) },
        preventDefault: () => void (prevented = true),
      },
      '# 标题\n\n[卡片](note:n1)',
    );
    expect(ok).toBe(true);
    expect(prevented).toBe(true);
    expect(written['text/plain']).toBe('# 标题\n\n[卡片](note:n1)');
    expect(written['text/html']).toContain('<h2>标题</h2>');
    expect(JSON.parse(written['application/x-note-doc+json'] ?? '{}').refs).toEqual({ notes: ['n1'], docs: [] });
  });

  it('含卡片引用 / 卡片嵌入 / 文档内链的选区复制保留 Markdown 源并写三 MIME', () => {
    const written: Record<string, string> = {};
    const markdown = '[摘要](note:n1)\n\n![嵌入](note:n2)\n\n[标题](doc:d1)';
    const ok = handleCopyEvent(
      {
        clipboardData: { setData: (type, data) => void (written[type] = data) },
        preventDefault: () => undefined,
      },
      markdown,
    );
    expect(ok).toBe(true);
    expect(written['text/plain']).toBe(markdown);
    expect(written['text/html']).toContain('href="note:n1"');
    expect(written['text/html']).toContain('href="note:n2"');
    expect(written['text/html']).toContain('href="doc:d1"');
    expect(JSON.parse(written['application/x-note-doc+json'] ?? '{}').refs).toEqual({ notes: ['n1', 'n2'], docs: ['d1'] });
  });
});

describe('单次编辑插入（一步撤销）', () => {
  it('优先调用一次 execCommand(insertText) 插入整段文本', () => {
    const calls: Array<[string, boolean, string]> = [];
    let rangeCalls = 0;
    const target: InsertTarget = {
      value: 'ab',
      setRangeText: () => void (rangeCalls += 1),
      dispatchEvent: () => true,
    };
    const ok = insertTextAtSelection(target, '# 标题\n\n**粗**', {
      execCommand: (cmd, ui, value) => {
        calls.push([cmd, ui, value]);
        return true;
      },
    });
    expect(ok).toBe(true);
    expect(calls).toEqual([['insertText', false, '# 标题\n\n**粗**']]);
    expect(rangeCalls).toBe(0);
  });

  it('execCommand 不可用时 setRangeText 替换选区并派发一次 input 事件', () => {
    let range: [string, number?, number?, string?] | null = null;
    const events: Array<{ type: string; init?: unknown }> = [];
    const target: InsertTarget = {
      value: 'hello world',
      selectionStart: 6,
      selectionEnd: 11,
      setRangeText: (replacement, start, end, mode) => {
        range = [replacement, start, end, mode];
        target.value = 'hello ' + replacement;
      },
      dispatchEvent: (event) => {
        events.push(event as unknown as { type: string; init?: unknown });
        return true;
      },
    };
    const ok = insertTextAtSelection(target, 'Markdown', {
      execCommand: () => {
        throw new Error('deprecated');
      },
      createInputEvent: (type, init) => ({ type, init }) as unknown as Event,
    });
    expect(ok).toBe(true);
    expect(range).toEqual(['Markdown', 6, 11, 'end']);
    expect(events).toHaveLength(1);
    expect(events[0]?.type).toBe('input');
    expect(events[0]?.init).toEqual({ bubbles: true, inputType: 'insertFromPaste', data: 'Markdown' });
  });

  it('既无 execCommand 也不支持 setRangeText 时返回 false', () => {
    expect(insertTextAtSelection({}, 'x')).toBe(false);
  });
});