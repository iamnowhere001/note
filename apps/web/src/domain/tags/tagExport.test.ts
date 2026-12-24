import { describe, expect, it } from 'vitest';
import type { LocalNote } from '@note/sync';
import { renderTagMarkdown, safeTagFileName, tagExportFileName } from './tagExport.ts';

function note(id: string, content: string, createdAt: number, over: Partial<LocalNote> = {}): LocalNote {
  return {
    id,
    content,
    createdAt,
    clientCreatedAt: createdAt,
    updatedAt: createdAt,
    pinned: false,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    serverRev: 1,
    dirty: false,
    localEditSeq: 1,
    neverSynced: false,
    ...over,
  };
}

const NOW = new Date(2026, 11, 20, 9, 30).getTime();
const NOTES: LocalNote[] = [
  note('b', '第二条 #读书', new Date(2026, 11, 2, 10, 0).getTime()),
  note('a', '第一条 #读书/认知 #认知', new Date(2026, 11, 1, 8, 5).getTime(), {
    attachmentIds: ['11111111-1111-7111-8111-111111111111'],
  }),
  note('c', '子标签笔记 #读书/认知/方法', new Date(2026, 11, 3, 12, 0).getTime()),
  note('d', '已删除 #读书', new Date(2026, 11, 4, 12, 0).getTime(), { deletedAt: NOW }),
  note('e', '别的标签 #生活', new Date(2026, 11, 5, 12, 0).getTime()),
];

describe('按标签导出 Markdown', () => {
  it('仅此标签：只导出精确贴这个标签的未删除笔记', () => {
    const result = renderTagMarkdown(NOTES, '读书', { includeChildren: false, now: NOW });
    expect(result.count).toBe(1);
    expect(result.filename).toBe('note-读书-2026-12-20.md');
    expect(result.markdown).toContain('# #读书');
    expect(result.markdown).toContain('> 导出时间：2026-12-20 09:30 · 共 1 条笔记');
    expect(result.markdown).toContain('## 2026-12-02 10:00');
    expect(result.markdown).toContain('第二条 #读书');
    expect(result.markdown).toContain('标签：#读书');
    expect(result.markdown).not.toContain('第一条');
    expect(result.markdown).not.toContain('子标签笔记');
    expect(result.markdown).not.toContain('已删除');
    expect(result.markdown).not.toContain('别的标签');
  });

  it('含子标签：包含自身与所有子孙标签笔记，按创建时间升序并去重', () => {
    const result = renderTagMarkdown(NOTES, '读书', { includeChildren: true, now: NOW });
    expect(result.count).toBe(3);
    expect(result.markdown.indexOf('第一条')).toBeLessThan(result.markdown.indexOf('第二条'));
    expect(result.markdown.indexOf('第二条')).toBeLessThan(result.markdown.indexOf('子标签笔记'));
    expect(result.markdown).toContain('标签：#读书/认知 #认知');
    expect(result.markdown).toContain('![图片](attachments/11111111-1111-7111-8111-111111111111)');
    expect(result.markdown).not.toContain('已删除');
    expect(result.markdown).not.toContain('别的标签');
  });

  it('无笔记时仍返回完整头部与计数 0', () => {
    const result = renderTagMarkdown(NOTES, '不存在', { now: NOW });
    expect(result.count).toBe(0);
    expect(result.markdown).toContain('共 0 条笔记');
    expect(result.markdown.endsWith('\n')).toBe(true);
  });

  it('文件名净化：路径分隔与非法字符替换为连字符，空白折叠，空值回落 tag', () => {
    expect(safeTagFileName('读书/认知')).toBe('读书-认知');
    expect(safeTagFileName(' a:b*c?d|e "f"<g> ')).toBe('a-b-c-d-e-f-g');
    expect(safeTagFileName('  /  ')).toBe('tag');
    expect(safeTagFileName('')).toBe('tag');
    expect(safeTagFileName('长'.repeat(50))).toHaveLength(40);
    expect(tagExportFileName('a/b', new Date(2026, 0, 5).getTime())).toBe('note-a-b-2026-01-05.md');
  });
});
