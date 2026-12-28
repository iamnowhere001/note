import { describe, expect, it } from 'vitest';
import {
  findLinkSegment,
  isLockedLinkKind,
  LINK_DIALOG_GAP,
  LINK_DIALOG_MARGIN,
  placeLinkDialog,
  validateLinkDraft,
  type InlineSlice,
} from './linkEdit.ts';

describe('文档链接编辑纯函数（M153-01）', () => {
  it('草稿校验：链接必填且在 URL 白名单内，文本留空回退为链接地址', () => {
    expect(validateLinkDraft({ text: '万维钢', href: ' https://example.com/a?b=1 ' })).toEqual({
      ok: true,
      text: '万维钢',
      href: 'https://example.com/a?b=1',
    });
    expect(validateLinkDraft({ text: '   ', href: 'https://example.com' })).toEqual({
      ok: true,
      text: 'https://example.com',
      href: 'https://example.com',
    });
    expect(validateLinkDraft({ text: 'x', href: 'doc:abc123#标题' })).toEqual({ ok: true, text: 'x', href: 'doc:abc123#标题' });
    expect(validateLinkDraft({ text: 'x', href: 'mailto:a@b.com' }).ok).toBe(true);
    expect(validateLinkDraft({ text: 'x', href: '' })).toEqual({ ok: false, error: 'invalid' });
    expect(validateLinkDraft({ text: 'x', href: '   ' })).toEqual({ ok: false, error: 'invalid' });
    expect(validateLinkDraft({ text: 'x', href: 'javascript:alert(1)' })).toEqual({ ok: false, error: 'invalid' });
    expect(validateLinkDraft({ text: 'x', href: 'example.com' })).toEqual({ ok: false, error: 'invalid' });
  });

  it('内链文字锁定：卡片引用 / 文档内链 / 附件只读，外链与 mailto 可改文本', () => {
    expect(isLockedLinkKind('note')).toBe(true);
    expect(isLockedLinkKind('doc')).toBe(true);
    expect(isLockedLinkKind('attachment')).toBe(true);
    expect(isLockedLinkKind('external')).toBe(false);
    expect(isLockedLinkKind('mailto')).toBe(false);
    expect(isLockedLinkKind('invalid')).toBe(false);
  });

  it('行内切片定位链接段：相邻同 href 合并、不同 href 断开、起点算在内终点算在外', () => {
    const slices: InlineSlice[] = [
      { size: 2, text: '前', href: null },
      { size: 3, text: '万维钢', href: 'https://a.com' },
      { size: 2, text: '：为', href: 'https://a.com' },
      { size: 2, text: '其它', href: null },
      { size: 1, text: '甲', href: 'https://b.com' },
      { size: 1, text: '乙', href: 'https://b.com' },
    ];
    // base=10：前=10..12，链接段=12..17，非链接 17..19，另一段 19..21
    const seg = findLinkSegment(slices, 10, 12);
    expect(seg).toEqual({ from: 12, to: 17, href: 'https://a.com', text: '万维钢：为' });
    expect(findLinkSegment(slices, 10, 16)).toEqual(seg);
    // 终点算在链接之后
    expect(findLinkSegment(slices, 10, 17)).toBeNull();
    expect(findLinkSegment(slices, 10, 10)).toBeNull();
    expect(findLinkSegment(slices, 10, 20)).toEqual({ from: 19, to: 21, href: 'https://b.com', text: '甲乙' });
  });

  it('弹层定位：默认在锚点下方，近底部翻到上方，水平与垂直都夹在视口内', () => {
    const viewport = { width: 1440, height: 900 };
    const size = { width: 416, height: 92 };
    expect(placeLinkDialog({ left: 300, top: 100, bottom: 124, width: 200, height: 24 }, size, viewport)).toEqual({
      left: 300,
      top: 124 + LINK_DIALOG_GAP,
    });
    // 近底部翻到上方
    const flipped = placeLinkDialog({ left: 300, top: 820, bottom: 844, width: 200, height: 24 }, size, viewport);
    expect(flipped.top).toBe(820 - LINK_DIALOG_GAP - 92);
    // 窄屏 390 水平夹取
    const narrow = placeLinkDialog({ left: 360, top: 200, bottom: 224, width: 80, height: 24 }, size, { width: 390, height: 844 });
    expect(narrow.left).toBe(LINK_DIALOG_MARGIN);
    expect(narrow.top).toBe(224 + LINK_DIALOG_GAP);
    // 锚点贴底且上下都放不下时仍夹在视口内
    const crowded = placeLinkDialog({ left: 12, top: 860, bottom: 880, width: 80, height: 20 }, { width: 416, height: 300 }, { width: 390, height: 844 });
    expect(crowded.top).toBeGreaterThanOrEqual(LINK_DIALOG_MARGIN);
    expect(crowded.top + 300).toBeLessThanOrEqual(844 - LINK_DIALOG_MARGIN);
    expect(crowded.left).toBe(LINK_DIALOG_MARGIN);
  });
});