import { describe, expect, it } from 'vitest';
import { mutationSchema } from './mutations.ts';
import {
  DOC_ICONS,
  DOC_LIMITS,
  docDeleteMutationSchema,
  docMutationSchema,
  docPutMutationSchema,
  docPutPayloadSchema,
  kbDeleteMutationSchema,
  kbPutMutationSchema,
  kbPutPayloadSchema,
} from './docs.ts';

const UUID = '0193b5c0-0000-7000-8000-000000000001';
const UUID_B = '0193b5c0-0000-7000-8000-000000000002';
const NOW = 1_766_100_000_000;

function docPayload(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kbId: UUID,
    parentId: null,
    title: '读书笔记',
    content: '# 第一章\n\n正文',
    icon: null,
    sortOrder: 1024,
    pinned: false,
    createdAt: NOW,
    deletedAt: null,
    conflictOf: null,
    attachmentIds: [],
    ...over,
  };
}

function kbPayload(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    title: '读书笔记',
    description: '长期摘录与心得',
    icon: null,
    sortOrder: 1024,
    pinned: false,
    createdAt: NOW,
    deletedAt: null,
    ...over,
  };
}

describe('知识库文档限额初值与图标白名单（ADR-0050 / 设计 §5.3）', () => {
  it('限额初值与设计文档表格一致', () => {
    expect(DOC_LIMITS).toMatchObject({
      kbTitle: 120,
      kbDescription: 500,
      docTitle: 200,
      docContent: 300_000,
      docContentWarnAt: 240_000,
      attachmentIds: 30,
      treeDepth: 8,
      pushTextWeight: 200_000,
      pullPageBytes: 512 * 1024,
      historyCount: 30,
      historyBytes: 2 * 1024 * 1024,
      pasteHtmlBytes: 2 * 1024 * 1024,
      pasteImageBytes: 5 * 1024 * 1024,
      pasteImageCount: 20,
      pasteImageTotalBytes: 20 * 1024 * 1024,
    });
    expect(DOC_LIMITS.docContentWarnAt).toBe(DOC_LIMITS.docContent * 0.8);
  });

  it('图标白名单恰好 48 个、互不重复，且覆盖标签原有预设（ADR-0053）', () => {
    expect(DOC_ICONS).toHaveLength(48);
    expect(new Set(DOC_ICONS).size).toBe(48);
    for (const icon of DOC_ICONS) {
      expect(icon.length).toBeGreaterThan(0);
    }
    const formerTagIcons = [
      '📌',
      '⭐',
      '📚',
      '💡',
      '✍️',
      '🧠',
      '📥',
      '🎯',
      '🌱',
      '🔥',
      '🗂',
      '❤️',
      '🧭',
      '✅',
      '💼',
      '💰',
      '📅',
      '🏠',
      '✈️',
      '🎓',
    ];
    for (const icon of formerTagIcons) {
      expect(DOC_ICONS, `缺少标签原预设 ${icon}`).toContain(icon);
    }
  });
});

describe('知识库 kb.put payload 校验', () => {
  it('合法 payload 通过；图标只接受白名单或 null', () => {
    expect(kbPutPayloadSchema.safeParse(kbPayload()).success).toBe(true);
    for (const icon of DOC_ICONS) {
      expect(kbPutPayloadSchema.safeParse(kbPayload({ icon })).success, icon).toBe(true);
    }
    expect(kbPutPayloadSchema.safeParse(kbPayload({ icon: null })).success).toBe(true);
    expect(kbPutPayloadSchema.safeParse(kbPayload({ icon: '🦄' })).success).toBe(false);
    expect(kbPutPayloadSchema.safeParse(kbPayload({ icon: 'book' })).success).toBe(false);
  });

  it('名称必填且 ≤120 码元，描述 ≤500 码元', () => {
    expect(kbPutPayloadSchema.safeParse(kbPayload({ title: 'a'.repeat(120) })).success).toBe(true);
    expect(kbPutPayloadSchema.safeParse(kbPayload({ title: 'a'.repeat(121) })).success).toBe(false);
    expect(kbPutPayloadSchema.safeParse(kbPayload({ title: '' })).success).toBe(false);
    expect(kbPutPayloadSchema.safeParse(kbPayload({ description: 'a'.repeat(500) })).success).toBe(true);
    expect(kbPutPayloadSchema.safeParse(kbPayload({ description: 'a'.repeat(501) })).success).toBe(false);
  });

  it('字段缺失或类型不对被拒绝', () => {
    expect(kbPutPayloadSchema.safeParse(kbPayload({ pinned: 'no' })).success).toBe(false);
    expect(kbPutPayloadSchema.safeParse(kbPayload({ sortOrder: 1.5 })).success).toBe(false);
    expect(kbPutPayloadSchema.safeParse(kbPayload({ deletedAt: 'yesterday' })).success).toBe(false);
    const { createdAt: _omit, ...missing } = kbPayload();
    expect(kbPutPayloadSchema.safeParse(missing).success).toBe(false);
  });
});

describe('文档 doc.put payload 校验', () => {
  it('合法 payload 通过（设计文档 §6.1 示例结构）', () => {
    const res = docPutPayloadSchema.safeParse(docPayload());
    expect(res.success).toBe(true);
    expect(docPutPayloadSchema.safeParse(docPayload({ title: '', content: '' })).success).toBe(true);
    expect(docPutPayloadSchema.safeParse(docPayload({ parentId: UUID_B, conflictOf: UUID_B })).success).toBe(true);
    expect(docPutPayloadSchema.safeParse(docPayload({ deletedAt: NOW })).success).toBe(true);
    for (const icon of DOC_ICONS) {
      expect(docPutPayloadSchema.safeParse(docPayload({ icon })).success, icon).toBe(true);
    }
    expect(docPutPayloadSchema.safeParse(docPayload({ icon: '🚀' })).success).toBe(false);
  });

  it('标题 ≤200 码元、正文 ≤300 000 UTF-16 码元（按码元而非字素计数）', () => {
    expect(docPutPayloadSchema.safeParse(docPayload({ title: 'a'.repeat(200) })).success).toBe(true);
    expect(docPutPayloadSchema.safeParse(docPayload({ title: 'a'.repeat(201) })).success).toBe(false);
    expect(docPutPayloadSchema.safeParse(docPayload({ content: 'a'.repeat(300_000) })).success).toBe(true);
    expect(docPutPayloadSchema.safeParse(docPayload({ content: 'a'.repeat(300_001) })).success).toBe(false);
    // 😀 是代理对（UTF-16 2 码元）：150 000 个 = 300 000 码元通过，150 001 个超限
    expect(docPutPayloadSchema.safeParse(docPayload({ content: '😀'.repeat(150_000) })).success).toBe(true);
    expect(docPutPayloadSchema.safeParse(docPayload({ content: '😀'.repeat(150_001) })).success).toBe(false);
  });

  it('attachmentIds ≤30 且每项必须是 UUID；kbId 必须是 UUID', () => {
    const ids30 = Array.from({ length: 30 }, (_, i) => `0193b5c0-0000-7000-8000-${String(i + 1).padStart(12, '0')}`);
    expect(docPutPayloadSchema.safeParse(docPayload({ attachmentIds: ids30 })).success).toBe(true);
    expect(docPutPayloadSchema.safeParse(docPayload({ attachmentIds: [...ids30, UUID] })).success).toBe(false);
    expect(docPutPayloadSchema.safeParse(docPayload({ attachmentIds: ['not-a-uuid'] })).success).toBe(false);
    expect(docPutPayloadSchema.safeParse(docPayload({ kbId: 'k1' })).success).toBe(false);
    expect(docPutPayloadSchema.safeParse(docPayload({ parentId: 'parent' })).success).toBe(false);
    expect(docPutPayloadSchema.safeParse(docPayload({ conflictOf: 'orig' })).success).toBe(false);
  });
});

describe('文档域 mutation schema（kb.put / doc.put / doc.delete / kb.delete）', () => {
  it('doc.put 接受示例包络并校验字段', () => {
    const m = {
      mutationId: UUID,
      type: 'doc.put',
      docId: UUID_B,
      baseRev: 3,
      editSeq: 12,
      clientAt: NOW,
      payload: docPayload(),
    };
    expect(docPutMutationSchema.safeParse(m).success).toBe(true);
    expect(docPutMutationSchema.safeParse({ ...m, baseRev: -1 }).success).toBe(false);
    expect(docPutMutationSchema.safeParse({ ...m, docId: 'nope' }).success).toBe(false);
    expect(docPutMutationSchema.safeParse({ ...m, mutationId: 'nope' }).success).toBe(false);
    const { payload: _omit, ...withoutPayload } = m;
    expect(docPutMutationSchema.safeParse(withoutPayload).success).toBe(false);
  });

  it('kb.put 接受合法包络并校验 id', () => {
    const m = { mutationId: UUID, type: 'kb.put', kbId: UUID_B, baseRev: 0, payload: kbPayload() };
    expect(kbPutMutationSchema.safeParse(m).success).toBe(true);
    expect(kbPutMutationSchema.safeParse({ ...m, kbId: 'k1' }).success).toBe(false);
    expect(kbPutMutationSchema.safeParse({ ...m, baseRev: 1.5 }).success).toBe(false);
  });

  it('doc.delete / kb.delete 无 payload，带 baseRev', () => {
    expect(
      docDeleteMutationSchema.safeParse({ mutationId: UUID, type: 'doc.delete', docId: UUID_B, baseRev: 2 }).success,
    ).toBe(true);
    expect(
      kbDeleteMutationSchema.safeParse({ mutationId: UUID, type: 'kb.delete', kbId: UUID_B, baseRev: 2 }).success,
    ).toBe(true);
    expect(docDeleteMutationSchema.safeParse({ mutationId: UUID, type: 'doc.delete', docId: UUID_B }).success).toBe(
      false,
    );
    expect(
      kbDeleteMutationSchema.safeParse({ mutationId: UUID, type: 'kb.delete', kbId: 'k1', baseRev: 2 }).success,
    ).toBe(false);
  });

  it('docMutationSchema 只接受四种文档域 mutation', () => {
    const samples = [
      { mutationId: UUID, type: 'kb.put', kbId: UUID_B, baseRev: 0, payload: kbPayload() },
      { mutationId: UUID, type: 'kb.delete', kbId: UUID_B, baseRev: 1 },
      { mutationId: UUID, type: 'doc.put', docId: UUID_B, baseRev: 0, payload: docPayload() },
      { mutationId: UUID, type: 'doc.delete', docId: UUID_B, baseRev: 1 },
    ];
    for (const m of samples) {
      expect(docMutationSchema.safeParse(m).success, m.type).toBe(true);
    }
    expect(
      docMutationSchema.safeParse({ mutationId: UUID, type: 'note.put', noteId: UUID_B, baseRev: 0, payload: {} })
        .success,
    ).toBe(false);
    expect(
      docMutationSchema.safeParse({ mutationId: UUID, type: 'doc.unknown', docId: UUID_B, baseRev: 0 }).success,
    ).toBe(false);
  });
});

describe('主协议 mutationSchema 接入文档域（M66-02 / ADR-0050）', () => {
  it('note/setting 与四种文档 mutation 均可通过主 mutationSchema', () => {
    const samples = [
      {
        mutationId: UUID,
        type: 'note.put',
        noteId: UUID_B,
        baseRev: 0,
        payload: { content: 'a', createdAt: NOW, pinned: false, deletedAt: null, conflictOf: null, attachmentIds: [] },
      },
      { mutationId: UUID, type: 'setting.put', noteId: 'settings', baseRev: 0, payload: { value: {} } },
      { mutationId: UUID, type: 'note.delete', noteId: UUID_B, baseRev: 1 },
      { mutationId: UUID, type: 'kb.put', kbId: UUID_B, baseRev: 0, payload: kbPayload() },
      { mutationId: UUID, type: 'kb.delete', kbId: UUID_B, baseRev: 1 },
      { mutationId: UUID, type: 'doc.put', docId: UUID_B, baseRev: 0, payload: docPayload() },
      { mutationId: UUID, type: 'doc.delete', docId: UUID_B, baseRev: 1 },
    ];
    for (const m of samples) {
      expect(mutationSchema.safeParse(m).success, m.type).toBe(true);
    }
  });

  it('非法文档 mutation 被主 mutationSchema 拒绝（长度/图标/缺字段）', () => {
    expect(
      mutationSchema.safeParse({
        mutationId: UUID,
        type: 'doc.put',
        docId: UUID_B,
        baseRev: 0,
        payload: docPayload({ content: 'a'.repeat(300_001) }),
      }).success,
    ).toBe(false);
    expect(
      mutationSchema.safeParse({
        mutationId: UUID,
        type: 'doc.put',
        docId: UUID_B,
        baseRev: 0,
        payload: docPayload({ icon: '🚀' }),
      }).success,
    ).toBe(false);
    expect(
      mutationSchema.safeParse({
        mutationId: UUID,
        type: 'kb.put',
        kbId: UUID_B,
        baseRev: 0,
        payload: kbPayload({ title: 'a'.repeat(121) }),
      }).success,
    ).toBe(false);
    expect(mutationSchema.safeParse({ mutationId: UUID, type: 'kb.delete', kbId: UUID_B }).success).toBe(false);
    expect(
      mutationSchema.safeParse({
        mutationId: UUID,
        type: 'doc.put',
        docId: 'not-uuid',
        baseRev: 0,
        payload: docPayload(),
      }).success,
    ).toBe(false);
  });
});
