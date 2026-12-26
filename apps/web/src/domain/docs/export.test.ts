import { describe, expect, it } from 'vitest';
import type { LocalDoc, LocalKb } from '@note/sync';
import { readZip } from '../transfer/zip.ts';
import { parseMarkdownUpload } from './importMarkdown.ts';
import {
  buildKbExportZip,
  docExportFileName,
  kbExportEntries,
  kbExportFileName,
  renderDocMarkdown,
  safeDocFileName,
} from './export.ts';

function makeDoc(over: Partial<LocalDoc> & { id: string }): LocalDoc {
  return {
    kbId: 'kb-1',
    parentId: null,
    title: '未命名',
    content: '',
    icon: null,
    sortOrder: 1024,
    pinned: false,
    createdAt: 1,
    clientCreatedAt: 1,
    updatedAt: 1,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    serverRev: 0,
    dirty: false,
    localEditSeq: 1,
    neverSynced: false,
    ...over,
  };
}

const KB: Pick<LocalKb, 'id' | 'title'> = { id: 'kb-1', title: '增援未来' };

const dec = new TextDecoder();

describe('文档导出文件名净化', () => {
  it('替换路径分隔与非法字符，折叠空白并去掉首尾点与空格', () => {
    expect(safeDocFileName('a/b\\c:d*e?f"g<h>i|j')).toBe('a-b-c-d-e-f-g-h-i-j');
    expect(safeDocFileName('  标题   带空格  ')).toBe('标题 带空格');
    expect(safeDocFileName('..隐藏. ')).toBe('隐藏');
  });

  it('空标题回落「未命名文档」，超长标题截断到 60 字', () => {
    expect(safeDocFileName('   ')).toBe('未命名文档');
    expect(safeDocFileName('...')).toBe('未命名文档');
    expect([...safeDocFileName('长'.repeat(80))]).toHaveLength(60);
  });

  it('单篇文件名以 .md 结尾', () => {
    expect(docExportFileName('《出埃及记》')).toBe('《出埃及记》.md');
    expect(docExportFileName('')).toBe('未命名文档.md');
  });
});

describe('文档导出 Markdown 渲染', () => {
  it('标题成为文首 H1，正文原样跟在后面并以换行收尾', () => {
    const md = renderDocMarkdown({ title: ' 出埃及记 ', content: '\n第一段\n\n- 列表项  \n' });
    expect(md).toBe('# 出埃及记\n\n第一段\n\n- 列表项  \n');
  });

  it('空标题用「未命名文档」，空正文只留标题行', () => {
    expect(renderDocMarkdown({ title: '', content: '正文' })).toBe('# 未命名文档\n\n正文\n');
    expect(renderDocMarkdown({ title: '空文档', content: '   \n' })).toBe('# 空文档\n');
  });

  it('产物可被 Markdown 导入解析回原文档（标题 + 正文往返一致）', () => {
    const md = renderDocMarkdown({ title: '探索和生发', content: '第一段\n\n## 小节\n\n正文' });
    const res = parseMarkdownUpload({ name: 'x.md', bytes: new TextEncoder().encode(md) });
    expect(res).toEqual({ ok: true, doc: { title: '探索和生发', content: '第一段\n\n## 小节\n\n正文\n' } });
  });
});

describe('知识库批量导出', () => {
  const docs: LocalDoc[] = [
    makeDoc({ id: 'd2', title: '子文档', parentId: 'd1', sortOrder: 1 }),
    makeDoc({ id: 'd1', title: '根文档', parentId: null, sortOrder: 1, content: '根正文' }),
    makeDoc({ id: 'd3', title: '第二根', parentId: null, sortOrder: 2 }),
    makeDoc({ id: 'dx', title: '已删除', parentId: null, sortOrder: 3, deletedAt: 10 }),
    makeDoc({ id: 'dy', kbId: 'kb-2', title: '别库文档', parentId: null, sortOrder: 0 }),
  ];

  it('批量导出条目按树前序排列并带层级，排除已删与别库文档', () => {
    expect(kbExportEntries(docs, 'kb-1')).toEqual([
      { id: 'd1', title: '根文档', depth: 1 },
      { id: 'd2', title: '子文档', depth: 2 },
      { id: 'd3', title: '第二根', depth: 1 },
    ]);
  });

  it('只打包选中的未删文档，一篇文档对应一个 .md，同名自动去重', () => {
    const same: LocalDoc[] = [
      makeDoc({ id: 'a', title: '笔记', sortOrder: 1, content: '甲' }),
      makeDoc({ id: 'b', title: '笔记', sortOrder: 2, content: '乙' }),
      makeDoc({ id: 'c', title: '其他', sortOrder: 3, content: '丙' }),
    ];
    const picked = new Set(['a', 'b']);
    const now = new Date(2026, 11, 26, 10, 0).getTime();
    const out = buildKbExportZip(KB, same, picked, now);
    expect(out.count).toBe(2);
    expect(out.filename).toBe('增援未来-2026-12-26.zip');
    const files = readZip(out.bytes);
    expect(files.map((f) => f.path)).toEqual(['笔记.md', '笔记-2.md']);
    expect(dec.decode(files[0]!.data)).toBe('# 笔记\n\n甲\n');
    expect(dec.decode(files[1]!.data)).toBe('# 笔记\n\n乙\n');
  });

  it('未选任何文档时导出计数为 0，ZIP 内没有任何文件', () => {
    const out = buildKbExportZip(KB, docs, new Set(), 0);
    expect(out.count).toBe(0);
    expect(readZip(out.bytes)).toEqual([]);
  });

  it('ZIP 文件名带知识库名与日期，知识库名同样净化', () => {
    const now = new Date(2026, 11, 26, 10, 0).getTime();
    expect(kbExportFileName('a/b', now)).toBe('a-b-2026-12-26.zip');
    expect(kbExportFileName('  ', now)).toBe('未命名文档-2026-12-26.zip');
  });

  it('批量 ZIP 内容按树前序且不含未选 / 已删 / 别库文档', () => {
    const out = buildKbExportZip(KB, docs, new Set(['d1', 'd2', 'dx', 'dy']), new Date(2026, 11, 26).getTime());
    const files = readZip(out.bytes);
    expect(files.map((f) => f.path)).toEqual(['根文档.md', '子文档.md']);
    expect(dec.decode(files[0]!.data)).toBe('# 根文档\n\n根正文\n');
  });
});