import { describe, expect, it } from 'vitest';
import { CALLOUT_LABELS, calloutKindOfText, calloutMarker, extractCallout, normalizeCalloutMarkers } from './callout.ts';

describe('提示块识别（M88-05）', () => {
  it('识别 NOTE / TIP / IMPORTANT / WARNING / CAUTION 与标记前缀长度', () => {
    expect(calloutKindOfText('[!NOTE]\n内容')).toBe('note');
    expect(calloutKindOfText('[!tip] 内容')).toBe('tip');
    expect(calloutKindOfText('[!IMPORTANT]\n内容')).toBe('important');
    expect(calloutKindOfText('[!WARNING]\n内容')).toBe('warning');
    expect(calloutKindOfText('[!CAUTION]\n内容')).toBe('caution');
    expect(calloutKindOfText('普通引用')).toBeNull();
    expect(calloutMarker('[!NOTE]\n原文')?.length).toBe(8);
    expect(Object.values(CALLOUT_LABELS)).toEqual(['提示', '技巧', '重要', '注意', '警告']);
  });

  it('extractCallout 剥离首行标记并保留其余块与段落内剩余文本', () => {
    const para = { type: 'paragraph', children: [{ type: 'text', value: '[!NOTE]\n提示正文' }, { type: 'strong', children: [] }] };
    const after = { type: 'paragraph', children: [{ type: 'text', value: '第二段' }] };
    const res = extractCallout([para, after]);
    expect(res?.kind).toBe('note');
    expect(res?.rest).toHaveLength(2);
    expect(res?.rest[0]?.children?.[0]?.value).toBe('提示正文');
    expect(res?.rest[0]?.children?.[1]?.type).toBe('strong');
    expect(res?.rest[1]).toBe(after);
  });

  it('非提示块（首段非标记 / 非段落首行 / 空输入）返回 null', () => {
    expect(extractCallout([])).toBeNull();
    expect(extractCallout([{ type: 'paragraph', children: [{ type: 'text', value: '普通引用' }] }])).toBeNull();
    expect(extractCallout([{ type: 'paragraph', children: [{ type: 'strong', children: [] }] }])).toBeNull();
    expect(extractCallout([{ type: 'list' }])).toBeNull();
  });

  it('序列化还原转义 marker：仅还原引用块行首，不误伤普通文本', () => {
    expect(normalizeCalloutMarkers('> \\[!NOTE]\n> 提示正文')).toBe('> [!NOTE]\n> 提示正文');
    expect(normalizeCalloutMarkers('> > \\[!WARNING]\n> > 嵌套')).toBe('> > [!WARNING]\n> > 嵌套');
    expect(normalizeCalloutMarkers('普通文本 \\[!NOTE]')).toBe('普通文本 \\[!NOTE]');
  });

  it('仅标记内容时 rest 不含空段落', () => {
    const res = extractCallout([{ type: 'paragraph', children: [{ type: 'text', value: '[!WARNING]\n' }] }]);
    expect(res?.kind).toBe('warning');
    expect(res?.rest).toEqual([]);
  });
});
