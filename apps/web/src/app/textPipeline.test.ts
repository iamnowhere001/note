/**
 * 三套文本管线共享语料一致性测试（M101-07）。
 * 语料与期望在 domain/text/pipelineFixtures.ts；本文件只放三条管线的适配器：
 *   笔记（parseInline / parseRich / richToPlain）· 阅读（parseDoc）· 编辑支持门（analyzeWysiwygSupport）。
 */
import { describe, expect, it } from 'vitest';
import { parseDoc, type MdNode } from '../components/docs/parse.ts';
import { analyzeWysiwygSupport } from '../domain/docs/editorSupport.ts';
import { parseInline, parseRich, richToPlain, type InlineNode } from '../domain/rich/richText.ts';
import { PIPELINE_FIXTURES, type InlineRun, type MemoExpectation, type ReadingExpectation } from '../domain/text/pipelineFixtures.ts';

function pushRun(runs: InlineRun[], text: string, marks: string[]): void {
  if (text.length === 0) return;
  const last = runs[runs.length - 1];
  if (last && last.marks.join(',') === marks.join(',')) last.text += text;
  else runs.push({ text, marks: [...marks] });
}

/** 笔记富文本：行内分段（加粗 / 下划线 / 删除线 / 提及） */
function memoRuns(source: string): InlineRun[] {
  const runs: InlineRun[] = [];
  const walk = (nodes: InlineNode[], marks: string[]): void => {
    for (const node of nodes) {
      if (node.kind === 'text') pushRun(runs, node.text, marks);
      else if (node.kind === 'mention') pushRun(runs, `@${node.label}`, [...marks, 'mention']);
      else walk(node.children, [...marks, node.mark]);
    }
  };
  walk(parseInline(source), []);
  return runs;
}

function memoActual(source: string): MemoExpectation {
  return {
    runs: memoRuns(source),
    plain: richToPlain(source, { listMarkers: false }),
    blocks: parseRich(source).map((b) => b.kind),
  };
}

/** 知识库阅读：mdast 行内分段（strong→bold、emphasis→italic、delete→strike、inlineCode→code、inlineMath→math、link→link） */
function readingRuns(tree: MdNode): InlineRun[] {
  const runs: InlineRun[] = [];
  const walk = (node: MdNode, marks: string[]): void => {
    switch (node.type) {
      case 'text':
        pushRun(runs, node.value ?? '', marks);
        return;
      case 'inlineCode':
        pushRun(runs, node.value ?? '', [...marks, 'code']);
        return;
      case 'inlineMath':
        pushRun(runs, node.value ?? '', [...marks, 'math']);
        return;
      case 'break':
        pushRun(runs, '\n', marks);
        return;
      case 'strong':
        for (const child of node.children ?? []) walk(child, [...marks, 'bold']);
        return;
      case 'emphasis':
        for (const child of node.children ?? []) walk(child, [...marks, 'italic']);
        return;
      case 'delete':
        for (const child of node.children ?? []) walk(child, [...marks, 'strike']);
        return;
      case 'underline':
        for (const child of node.children ?? []) walk(child, [...marks, 'underline']);
        return;
      case 'textColor':
        for (const child of node.children ?? []) walk(child, [...marks, `color:${node.color ?? ''}`]);
        return;
      case 'textBg':
        for (const child of node.children ?? []) walk(child, [...marks, `bg:${node.color ?? ''}`]);
        return;
      case 'link':
        for (const child of node.children ?? []) walk(child, [...marks, 'link']);
        return;
      default:
        for (const child of node.children ?? []) walk(child, marks);
    }
  };
  walk(tree, []);
  return runs;
}

function readingActual(source: string): ReadingExpectation {
  const doc = parseDoc(source);
  return {
    runs: readingRuns(doc.tree),
    plain: doc.plainText,
    blocks: (doc.tree.children ?? []).map((c) => c.type),
  };
}

describe('M101-07 三套文本管线共享语料', () => {
  for (const fixture of PIPELINE_FIXTURES) {
    it(`${fixture.id}：${fixture.why}`, () => {
      if (fixture.memo) {
        const actual = memoActual(fixture.source);
        expect(actual.plain, '笔记纯文本').toBe(fixture.memo.plain);
        expect(actual.blocks, '笔记块类型').toEqual(fixture.memo.blocks);
        if (fixture.memo.runs) expect(actual.runs, '笔记行内分段').toEqual(fixture.memo.runs);
      }
      if (fixture.reading) {
        const actual = readingActual(fixture.source);
        expect(actual.plain, '阅读纯文本').toBe(fixture.reading.plain);
        expect(actual.blocks, '阅读块类型').toEqual(fixture.reading.blocks);
        if (fixture.reading.runs) expect(actual.runs, '阅读行内分段').toEqual(fixture.reading.runs);
      }
      expect(analyzeWysiwygSupport(fixture.source), '编辑支持门').toEqual(fixture.editing);
    });
  }

  it('共享子集：笔记与阅读的行内分段、纯文本逐字一致', () => {
    const shared = PIPELINE_FIXTURES.filter((f) => f.shared);
    expect(shared.length).toBeGreaterThanOrEqual(8);
    for (const fixture of shared) {
      const memo = memoActual(fixture.source);
      const reading = readingActual(fixture.source);
      expect(memo.plain, `${fixture.id} 纯文本`).toBe(reading.plain);
      // 块类型各自在语料里声明（flow/paragraph 词汇不同）；列表类语料只约定纯文本，行内分段不跨管线比对
      if (fixture.memo?.runs && fixture.reading?.runs) {
        expect(memo.runs, `${fixture.id} 行内分段`).toEqual(reading.runs);
      }
    }
  });

  it('每条语料都声明了笔记或阅读期望，分歧项都有 memo 与 reading 两侧对照', () => {
    for (const fixture of PIPELINE_FIXTURES) {
      expect(fixture.why.length, `${fixture.id} 缺 why`).toBeGreaterThan(0);
      if (fixture.shared) {
        expect(fixture.memo, `${fixture.id} 共享语料缺 memo 期望`).toBeDefined();
        expect(fixture.reading, `${fixture.id} 共享语料缺 reading 期望`).toBeDefined();
      }
      const hasExpectation = fixture.memo !== undefined || fixture.reading !== undefined || fixture.editing.supported === false;
      expect(hasExpectation, `${fixture.id} 没有任何管线期望`).toBe(true);
    }
  });
});
