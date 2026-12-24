import { describe, expect, it } from 'vitest';
import { parseDocCached } from './parse.ts';

describe('文档解析缓存', () => {
  it('同一文档同一内容复用解析结果，内容变化后重新解析', () => {
    const first = parseDocCached('cache-doc-a', '# 标题\n\n正文');
    expect(parseDocCached('cache-doc-a', '# 标题\n\n正文')).toBe(first);
    const next = parseDocCached('cache-doc-a', '# 标题\n\n新正文');
    expect(next).not.toBe(first);
    expect(next.plainText).toContain('新正文');
  });

  it('只保留最近 2 篇，被淘汰的文档重新解析', () => {
    const a = parseDocCached('cache-doc-1', '# 一');
    parseDocCached('cache-doc-2', '# 二');
    parseDocCached('cache-doc-3', '# 三');
    expect(parseDocCached('cache-doc-1', '# 一')).not.toBe(a);
    const c = parseDocCached('cache-doc-3', '# 三');
    expect(parseDocCached('cache-doc-3', '# 三')).toBe(c);
  });
});
