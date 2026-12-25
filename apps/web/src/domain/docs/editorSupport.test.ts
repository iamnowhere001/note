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
});
