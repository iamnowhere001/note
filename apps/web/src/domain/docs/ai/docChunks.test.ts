import { describe, expect, it } from 'vitest';
import {
  clipDocForDigest,
  DOC_CHUNK_MAX,
  DOC_DIGEST_MAX,
  DOC_QA_TOTAL_MAX,
  pickTopChunks,
  splitDocChunks,
  suggestDocQuestions,
} from './docChunks.ts';
import { toQaChunks } from './docQa.ts';

describe('文档分块与本机检索（M104-07）：标题分节、超长切块、top 3 召回与素材上限', () => {
  it('按 Markdown 标题分节；无标题用「开头 / 正文」兜底且重名追加序号；空文档返回空', () => {
    expect(splitDocChunks('   \n')).toEqual([]);
    const plain = splitDocChunks('第一段。\n\n第二段。');
    expect(plain.map((c) => c.heading)).toEqual(['开头']);
    expect(plain[0]?.text).toContain('第二段');

    const doc = '# 总览\n开头说明\n\n## 方法\n方法正文\n\n## 方法\n第二段方法\n\n```\n# 代码里不算标题\n```\n';
    const chunks = splitDocChunks(doc);
    expect(chunks.map((c) => c.heading)).toEqual(['总览', '方法', '方法（2）']);
    expect(chunks[2]?.text).toContain('# 代码里不算标题');
    expect(new Set(chunks.map((c) => c.heading)).size).toBe(chunks.length);
  });

  it('超长小节按段落切成 ≤800 字的分块，并给续块加「（续N）」标题；单段超长硬切', () => {
    const para = '甲'.repeat(500);
    const long = `## 长节\n${[para, para, para, para].join('\n\n')}`;
    const chunks = splitDocChunks(long);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(chunk.text.length).toBeLessThanOrEqual(DOC_CHUNK_MAX);
    expect(chunks[0]?.heading).toBe('长节');
    expect(chunks[1]?.heading).toBe('长节（续2）');
    const huge = splitDocChunks(`## 巨段\n${'乙'.repeat(1700)}`);
    expect(huge.map((c) => c.text.length)).toEqual([800, 800, 100]);
  });

  it('文档要点出站截断 ≤4000（前 2400 + 中略 + 后 1600）', () => {
    const small = '短文';
    expect(clipDocForDigest(small)).toBe(small);
    const big = `${'甲'.repeat(2500)}${'乙'.repeat(2500)}`;
    const clipped = clipDocForDigest(big);
    expect(clipped.length).toBe(DOC_DIGEST_MAX);
    expect(clipped.startsWith('甲'.repeat(2400))).toBe(true);
    expect(clipped).toContain('中略');
    expect(clipped.endsWith('乙'.repeat(1590))).toBe(true);
  });

  it('本机检索取 top 3：按问题词命中次数排序；空文档返回空；问答分块总长 ≤2400', () => {
    const doc = '# 天气\n今天下雨，记得带伞。\n\n# 做饭\n番茄炒蛋先炒蛋再放番茄。\n\n# 读书\n读书要回头重读笔记。\n\n# 旅行\n去海边要早出发。\n';
    const chunks = splitDocChunks(doc);
    const picked = pickTopChunks(chunks, '做饭时番茄炒蛋怎么做？');
    expect(picked[0]?.heading).toBe('做饭');
    expect(picked).toHaveLength(3);
    expect(pickTopChunks([], '随便问')).toEqual([]);
    const qa = toQaChunks(splitDocChunks(`## 长\n${'字'.repeat(3000)}`));
    expect(qa.length).toBeLessThanOrEqual(3);
    for (const c of qa) expect(c.text.length).toBeLessThanOrEqual(DOC_CHUNK_MAX);
    expect(qa.reduce((n, c) => n + c.text.length, 0)).toBeLessThanOrEqual(DOC_QA_TOTAL_MAX);
  });

  it('两个建议问句：有真实小节标题时第二个引用它，否则问最后一段', () => {
    expect(suggestDocQuestions([{ id: 'c0', heading: '开头', text: 'a' }])).toEqual(['这篇文档主要在说什么？', '最后一段说了什么？']);
    expect(suggestDocQuestions([{ id: 'c0', heading: '方法', text: 'a' }])).toEqual(['这篇文档主要在说什么？', '「方法」讲了什么？']);
  });
});