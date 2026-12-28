import { describe, expect, it } from 'vitest';
import type { LocalDoc, LocalKb } from '@note/sync';
import {
  DOCS_DOCS_FILE,
  DOCS_KB_FILE,
  activeDocsAttachmentIds,
  buildDocsBundleFiles,
  parseDocsBundleFromZip,
  sanitizePathSegment,
} from './docs-bundle.ts';

function kb(id: string, over: Partial<LocalKb> = {}): LocalKb {
  return {
    id,
    title: `知识库 ${id}`,
    description: '',
    icon: '📘',
    sortOrder: 0,
    pinned: false,
    createdAt: 1000,
    updatedAt: 1000,
    deletedAt: null,
    serverRev: 2,
    dirty: false,
    localEditSeq: 0,
    neverSynced: false,
    ...over,
  };
}

function doc(id: string, over: Partial<LocalDoc> = {}): LocalDoc {
  return {
    id,
    kbId: 'kb1',
    parentId: null,
    title: `文档 ${id}`,
    content: `正文 ${id}`,
    icon: null,
    sortOrder: 0,
    pinned: false,
    createdAt: 2000,
    clientCreatedAt: 2000,
    updatedAt: 2000,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    serverRev: 3,
    dirty: false,
    localEditSeq: 0,
    neverSynced: false,
    ...over,
  };
}

describe('知识库 / 文档导出包（ADR-0061）', () => {
  it('路径清洗：非法字符、尾部点空格、Windows 保留名、空标题兜底与 80 字节上限', () => {
    expect(sanitizePathSegment('a/b\\c:d*e?f"g<h>i|j', '未命名文档')).toBe('a_b_c_d_e_f_g_h_i_j');
    expect(sanitizePathSegment('  标题...  ', '未命名文档')).toBe('标题');
    expect(sanitizePathSegment('CON', '未命名文档')).toBe('_CON');
    expect(sanitizePathSegment('   ', '未命名文档')).toBe('未命名文档');
    expect(sanitizePathSegment('///', '未命名文档')).toBe('___');
    const long = sanitizePathSegment('长'.repeat(60), '未命名文档');
    expect(new TextEncoder().encode(long).length).toBeLessThanOrEqual(80);
  });

  it('ZIP 含 knowledge-bases.json、docs.json 与按树路径的 Markdown；重名加序号、已删文档只留在 JSON', () => {
    const kbs = [kb('kb1', { title: '工作/笔记' }), kb('kb2', { title: '工作_笔记' })];
    const docs = [
      doc('d1', { title: '总览' }),
      doc('d2', { parentId: 'd1', title: '子文档' }),
      doc('d3', { title: '同名' }),
      doc('d4', { title: '同名' }),
      doc('d5', { title: '回收站', deletedAt: 3000 }),
    ];
    const built = buildDocsBundleFiles({ kbs, docs }, '2026-12-28T00:00:00.000Z');
    const paths = built.files.map((f) => f.path);
    expect(paths).toContain(DOCS_KB_FILE);
    expect(paths).toContain(DOCS_DOCS_FILE);
    expect(paths).toContain('docs/工作_笔记/总览.md');
    expect(paths).toContain('docs/工作_笔记/总览/子文档.md');
    expect(paths).toContain('docs/工作_笔记/同名.md');
    expect(paths).toContain('docs/工作_笔记/同名-2.md');
    expect(paths).not.toContain('docs/工作_笔记/回收站.md');
    const md = new TextDecoder().decode(built.files.find((f) => f.path === 'docs/工作_笔记/总览.md')!.data);
    expect(md).toBe('# 总览\n\n正文 d1\n');
    const parsed = parseDocsBundleFromZip(built.files)!;
    expect(parsed.kbs.map((k) => k.id)).toEqual(['kb1', 'kb2']);
    expect(parsed.docs.map((d) => d.id)).toContain('d5');
    expect(built.paths['d2']).toBe('docs/工作_笔记/总览/子文档.md');
  });

  it('解析容错：缺字段补默认值、未知图标降为 null、孤儿文档（知识库缺失）丢弃', () => {
    const files = [
      {
        path: DOCS_KB_FILE,
        data: new TextEncoder().encode(JSON.stringify({ knowledgeBases: [{ id: 'kb1', title: '库', createdAt: 1, icon: '🦄' }] })),
      },
      {
        path: DOCS_DOCS_FILE,
        data: new TextEncoder().encode(
          JSON.stringify({
            docs: [
              { id: 'd1', kbId: 'kb1', title: '好文档', createdAt: 2, content: '正文', attachmentIds: ['a1', 2] },
              { id: 'd2', kbId: 'missing', title: '孤儿', createdAt: 3 },
            ],
          }),
        ),
      },
    ];
    const parsed = parseDocsBundleFromZip(files)!;
    expect(parsed.kbs).toHaveLength(1);
    expect(parsed.kbs[0]).toMatchObject({ id: 'kb1', icon: null, description: '', serverRev: 0, dirty: false });
    expect(parsed.docs).toHaveLength(1);
    expect(parsed.docs[0]).toMatchObject({ id: 'd1', attachmentIds: ['a1'], serverRev: 0, parentId: null, updatedAt: 2 });
    expect(parseDocsBundleFromZip([])).toBeNull();
  });

  it('活跃文档附件：跳过已删文档 / 已删库；kb/doc 列表来自 store', () => {
    const bundle = {
      kbs: [kb('kb1'), kb('kb2', { deletedAt: 5 })],
      docs: [doc('d1', { attachmentIds: ['a1'] }), doc('d2', { deletedAt: 9, attachmentIds: ['a2'] }), doc('d3', { kbId: 'kb2', attachmentIds: ['a3'] })],
    };
    expect([...activeDocsAttachmentIds(bundle)]).toEqual(['a1']);
  });
});