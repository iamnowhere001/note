import { describe, expect, it } from 'vitest';
import {
  blockIndexAtPos,
  blockIndexAtY,
  blockSpanAt,
  blockSpans,
  dropBoundaryAtY,
  dropLineY,
  insertAbovePos,
  planBlockMove,
  type BlockDocLike,
} from './blockAnchor.ts';

function makeDoc(types: string[]): BlockDocLike {
  return {
    childCount: types.length,
    child: (i) => ({ nodeSize: 2 + types[i]!.length * 2, type: { name: types[i]! } }),
  };
}

describe('块定位（M88-03）', () => {
  it('空文档无块：索引 -1，边界与插入点为空', () => {
    const doc = makeDoc([]);
    expect(blockSpans(doc)).toEqual([]);
    expect(blockIndexAtPos(doc, 0)).toBe(-1);
    expect(blockSpanAt(doc, 0)).toBeNull();
    expect(insertAbovePos(doc, 0)).toBeNull();
  });

  it('首块/末块/嵌套文本位置都能定位顶层块，边界归前一块', () => {
    const doc = makeDoc(['paragraph', 'code_block', 'table']);
    const spans = blockSpans(doc);
    expect(spans.map((s) => [s.index, s.from, s.to, s.type])).toEqual([
      [0, 0, 20, 'paragraph'],
      [1, 20, 42, 'code_block'],
      [2, 42, 54, 'table'],
    ]);
    expect(blockIndexAtPos(doc, 0)).toBe(0);
    expect(blockIndexAtPos(doc, 1)).toBe(0);
    expect(blockIndexAtPos(doc, 20)).toBe(0);
    expect(blockIndexAtPos(doc, 21)).toBe(1);
    expect(blockIndexAtPos(doc, 42)).toBe(1);
    expect(blockIndexAtPos(doc, 53)).toBe(2);
    expect(blockIndexAtPos(doc, 999)).toBe(2);
  });

  it('上方插入点为目标块起始位置（代码块/表格同样不拆分）', () => {
    const doc = makeDoc(['paragraph', 'code_block', 'table']);
    expect(insertAbovePos(doc, 0)).toBe(0);
    expect(insertAbovePos(doc, 1)).toBe(20);
    expect(insertAbovePos(doc, 2)).toBe(42);
    expect(blockSpanAt(doc, 1)).toMatchObject({ from: 20, to: 42, type: 'code_block' });
  });
});

describe('鼠标纵坐标命中与拖拽落点（M88-03）', () => {
  const rects = [
    { top: 100, bottom: 130 },
    { top: 150, bottom: 200 },
    { top: 220, bottom: 260 },
  ];

  it('命中块内返回该块；块间隙取最近中心', () => {
    expect(blockIndexAtY(rects, 115)).toBe(0);
    expect(blockIndexAtY(rects, 175)).toBe(1);
    expect(blockIndexAtY(rects, 140)).toBe(0);
    expect(blockIndexAtY(rects, 212)).toBe(2);
    expect(blockIndexAtY([], 100)).toBeNull();
  });

  it('落点边界按中线判定，指示线落在块间中点/首尾', () => {
    expect(dropBoundaryAtY(rects, 90)).toBe(0);
    expect(dropBoundaryAtY(rects, 141)).toBe(1);
    expect(dropBoundaryAtY(rects, 212)).toBe(2);
    expect(dropBoundaryAtY(rects, 300)).toBe(3);
    expect(dropLineY(rects, 0)).toBe(100);
    expect(dropLineY(rects, 1)).toBe(140);
    expect(dropLineY(rects, 2)).toBe(210);
    expect(dropLineY(rects, 3)).toBe(260);
    expect(dropLineY([], 0)).toBeNull();
  });
});

describe('块移动计划（M88-03）', () => {
  const doc = makeDoc(['paragraph', 'code_block', 'table']);

  it('上移/下移生成先删后插的单事务计划与最终索引', () => {
    expect(planBlockMove(doc, 2, 1)).toEqual({ deleteFrom: 42, deleteTo: 54, insertAt: 20, resultIndex: 1 });
    expect(planBlockMove(doc, 0, 2)).toEqual({ deleteFrom: 0, deleteTo: 20, insertAt: 22, resultIndex: 1 });
    expect(planBlockMove(doc, 1, 3)).toEqual({ deleteFrom: 20, deleteTo: 42, insertAt: 32, resultIndex: 2 });
  });

  it('落在自身前后、越界或空文档无计划（不产生多余撤销步）', () => {
    expect(planBlockMove(doc, 1, 1)).toBeNull();
    expect(planBlockMove(doc, 1, 2)).toBeNull();
    expect(planBlockMove(doc, -1, 0)).toBeNull();
    expect(planBlockMove(doc, 3, 0)).toBeNull();
    expect(planBlockMove(doc, 0, 4)).toBeNull();
    expect(planBlockMove(makeDoc([]), 0, 0)).toBeNull();
  });
});
