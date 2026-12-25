import { describe, expect, it } from 'vitest';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { topBlockInfo, type TopBlockDocLike, type TopBlockNodeLike } from './blockKind.ts';
import { BLOCK_PALETTE } from './blockPalette.ts';

function node(name: string, attrs: Record<string, unknown> = {}, children: TopBlockNodeLike[] = []): TopBlockNodeLike {
  return { type: { name }, attrs, childCount: children.length, child: (i) => children[i]! };
}

function doc(...nodes: TopBlockNodeLike[]): TopBlockDocLike {
  return { childCount: nodes.length, child: (i) => nodes[i]! };
}

describe('顶层块类型推导（M93-01）', () => {
  it('正文 / 各级标题 / 列表 / 任务 / 引用 / 代码块映射到工具条块类型', () => {
    const d = doc(
      node('paragraph'),
      node('heading', { level: 1 }),
      node('heading', { level: 5 }),
      node('bullet_list', {}, [node('list_item', { checked: null })]),
      node('bullet_list', {}, [node('list_item', { checked: false })]),
      node('ordered_list', {}, [node('list_item', { checked: null })]),
      node('blockquote', {}, [node('paragraph')]),
      node('code_block', { language: '' }),
    );
    expect(topBlockInfo(d, 0)).toEqual({ kind: 'paragraph', canTurn: true, isList: false });
    expect(topBlockInfo(d, 1).kind).toBe('h1');
    expect(topBlockInfo(d, 2).kind).toBe('h5');
    expect(topBlockInfo(d, 3)).toEqual({ kind: 'bullet', canTurn: true, isList: true });
    expect(topBlockInfo(d, 4).kind).toBe('task');
    expect(topBlockInfo(d, 5).kind).toBe('ordered');
    expect(topBlockInfo(d, 6)).toEqual({ kind: 'quote', canTurn: true, isList: false });
    expect(topBlockInfo(d, 7)).toEqual({ kind: 'code', canTurn: true, isList: false });
  });

  it('表格 / 分割线等块不参与类型切换，越界返回 other', () => {
    const d = doc(node('table'), node('hr'));
    expect(topBlockInfo(d, 0)).toEqual({ kind: 'other', canTurn: false, isList: false });
    expect(topBlockInfo(d, 1).canTurn).toBe(false);
    expect(topBlockInfo(d, 5).kind).toBe('other');
    expect(topBlockInfo(d, -1).canTurn).toBe(false);
  });

  it('块类型面板 11 项顺序对齐参考截图，文案全部取自 docsCopy', () => {
    expect(BLOCK_PALETTE.map((item) => item.kind)).toEqual([
      'paragraph',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'ordered',
      'bullet',
      'task',
      'code',
      'quote',
    ]);
    expect(BLOCK_PALETTE[0]?.label).toBe(DOCS_COPY.docsToolbarParagraph);
    expect(BLOCK_PALETTE[6]?.label).toBe(DOCS_COPY.docsSlashOrderedList);
    expect(BLOCK_PALETTE[10]?.label).toBe(DOCS_COPY.docsSlashQuote);
  });
});