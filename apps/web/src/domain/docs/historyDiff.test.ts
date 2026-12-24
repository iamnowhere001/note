import { describe, expect, it } from 'vitest';
import { diffLines, diffParagraphs, diffStats, historyDeltas, paragraphsOf, previewLine } from './historyDiff.ts';

describe('本机历史差异纯逻辑（M68-05）', () => {
  it('行级 LCS：新增、删除与保留行按顺序输出', () => {
    const rows = diffLines('第一行\n第二行\n第三行', '第一行\n第二行改\n第三行');
    expect(rows.map((r) => `${r.type}:${r.text}`)).toEqual(['same:第一行', 'del:第二行', 'add:第二行改', 'same:第三行']);
  });

  it('段落级对齐 + 段内行级差异：修改段落成对展示，新增/删除整段标记', () => {
    const oldText = '甲\n\n乙第一行\n乙第二行\n\n丙';
    const newText = '甲\n\n乙第一行\n乙第二行改\n\n丁';
    const diffs = diffParagraphs(oldText, newText);
    expect(diffs.map((d) => d.status)).toEqual(['same', 'changed', 'changed']);
    expect(diffs[1]!.rows.map((r) => `${r.type}:${r.text}`)).toEqual(['same:乙第一行', 'del:乙第二行', 'add:乙第二行改']);
    expect(diffs[2]!.rows.map((r) => `${r.type}:${r.text}`)).toEqual(['del:丙', 'add:丁']);
  });

  it('段落切分忽略空行与首尾空白，空文档无段落', () => {
    expect(paragraphsOf('')).toEqual([]);
    expect(paragraphsOf(' \n\n ')).toEqual([]);
    expect(paragraphsOf('一\n\n \n二')).toEqual(['一', '二']);
  });

  it('统计字数变化（新增/删除字符数）与历史条目 delta（最近在前，最旧对比空白）', () => {
    const stats = diffStats(diffParagraphs('旧内容', '新内容更多'));
    expect(stats).toEqual({ added: 5, removed: 3 });
    const deltas = historyDeltas([{ content: '第二版' }, { content: '第一版内容' }]);
    expect(deltas[0]).toEqual({ added: 3, removed: 5 });
    expect(deltas[1]).toEqual({ added: 5, removed: 0 });
  });

  it('预览首行为首个非空行并截断 48 字', () => {
    expect(previewLine('\n\n  标题行  \n正文')).toBe('标题行');
    expect(previewLine('')).toBe('');
    const long = '字'.repeat(60);
    expect(previewLine(long)).toBe(`${'字'.repeat(48)}…`);
  });
});
