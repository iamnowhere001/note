import { describe, expect, it } from 'vitest';
import {
  FIDELITY_CORPUS_SUPPORTED,
  FIDELITY_CORPUS_UNSUPPORTED,
  analyzeWysiwygSupport,
} from './editorSupport.ts';

describe('WYSIWYG 支持子集与降级判定（M68-02 / ADR-0052 #3）', () => {
  it('支持子集语料全部允许所见即所得（含分隔线 --- 不误判）', () => {
    for (const md of FIDELITY_CORPUS_SUPPORTED) {
      expect(analyzeWysiwygSupport(md)).toEqual({ supported: true, reasons: [] });
    }
  });

  it('不支持语法语料给出原因并强制源码模式', () => {
    const expected = [
      'raw-html',
      'reference-definition',
      'footnote',
      'math-inline',
      'math-block',
      'directive',
      'frontmatter',
    ];
    FIDELITY_CORPUS_UNSUPPORTED.forEach((md, i) => {
      const res = analyzeWysiwygSupport(md);
      expect(res.supported).toBe(false);
      expect(res.reasons).toContain(expected[i]);
    });
  });

  it('空文档可直接进入编辑', () => {
    expect(analyzeWysiwygSupport('   \n')).toEqual({ supported: true, reasons: [] });
  });

  it('提示块默认允许所见即所得（M88-05 移出强制降级清单）', () => {
    expect(analyzeWysiwygSupport('> [!NOTE]\n> 提示内容\n')).toEqual({ supported: true, reasons: [] });
    expect(analyzeWysiwygSupport('> [!WARNING]\n> 注意内容\n')).toEqual({ supported: true, reasons: [] });
  });

  it('行内格式白名单放行（ADR-0057），其余原始 HTML 与非法 style 仍强制源码模式', () => {
    expect(
      analyzeWysiwygSupport('<u>下划线</u> <span style="color:#d83931">红</span> <span style="background-color:#fff3c4">底</span>'),
    ).toEqual({ supported: true, reasons: [] });
    expect(analyzeWysiwygSupport('<span style="font-size:20px">大</span>').reasons).toContain('raw-html');
    expect(analyzeWysiwygSupport('<span style="color:red">红</span>').reasons).toContain('raw-html');
    expect(analyzeWysiwygSupport('<u class="x">下划线</u>').reasons).toContain('raw-html');
    expect(analyzeWysiwygSupport('<div class="x">块</div>').reasons).toContain('raw-html');
  });

  it('块级对齐标记放行（ADR-0063），不误判为原始 HTML', () => {
    expect(analyzeWysiwygSupport('居中段落<!--align:center-->')).toEqual({ supported: true, reasons: [] });
    expect(analyzeWysiwygSupport('## 标题<!--align:justify-->\n\n<!--align:right-->')).toEqual({
      supported: true,
      reasons: [],
    });
  });
});
