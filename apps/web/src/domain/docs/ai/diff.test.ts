import { describe, expect, it } from 'vitest';
import { diffLines, diffText } from './diff.ts';

describe('选区润色 diff（M104-08）：单行字符级 / 多行行级 LCS，增删归并', () => {
  it('单行按字符级：相同段 eq、删段 del、增段 add，相邻同类合并', () => {
    expect(diffText('今天天气很好', '今天天气很好')).toEqual({ mode: 'char', ops: [{ kind: 'eq', text: '今天天气很好' }] });
    const res = diffText('先记下来', '先记下再回头');
    expect(res.mode).toBe('char');
    expect(res.ops).toEqual([
      { kind: 'eq', text: '先记下' },
      { kind: 'del', text: '来' },
      { kind: 'add', text: '再回头' },
    ]);
    const pureAdd = diffText('回头重读', '回头重读，补一句新理解');
    expect(pureAdd.ops).toEqual([
      { kind: 'eq', text: '回头重读' },
      { kind: 'add', text: '，补一句新理解' },
    ]);
    const pureDel = diffText('回头重读，补一句新理解', '回头重读');
    expect(pureDel.ops).toEqual([
      { kind: 'eq', text: '回头重读' },
      { kind: 'del', text: '，补一句新理解' },
    ]);
    expect(diffText('', '新增')).toEqual({ mode: 'char', ops: [{ kind: 'add', text: '新增' }] });
    expect(diffText('删掉', '')).toEqual({ mode: 'char', ops: [{ kind: 'del', text: '删掉' }] });
    expect(diffText('', '')).toEqual({ mode: 'char', ops: [] });
  });

  it('含换行时按行级：逐行判定，diffLines 展开成一行一条；跨行增删不改动未变行', () => {
    const before = '第一行\n第二行\n第三行';
    const after = '第一行\n改过的第二行\n第三行\n新增一行';
    const res = diffText(before, after);
    expect(res.mode).toBe('line');
    expect(diffLines(res.ops)).toEqual([
      { kind: 'eq', text: '第一行' },
      { kind: 'del', text: '第二行' },
      { kind: 'add', text: '改过的第二行' },
      { kind: 'eq', text: '第三行' },
      { kind: 'add', text: '新增一行' },
    ]);
    // 重建能力：把 add / eq 行拼回新文
    const rebuilt = diffLines(res.ops)
      .filter((op) => op.kind !== 'del')
      .map((op) => op.text)
      .join('\n');
    expect(rebuilt).toBe(after);
  });

  it('极端输入不崩：整段替换与超长文本退化为删 + 增', () => {
    expect(diffText('aaaa', 'bbbb')).toEqual({
      mode: 'char',
      ops: [
        { kind: 'del', text: 'aaaa' },
        { kind: 'add', text: 'bbbb' },
      ],
    });
    const hugeA = '甲'.repeat(2100);
    const hugeB = '乙'.repeat(2100);
    const res = diffText(hugeA, hugeB);
    expect(res.mode).toBe('char');
    expect(res.ops.map((op) => op.kind)).toEqual(['del', 'add']);
  });
});