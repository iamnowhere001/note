import { describe, expect, it } from 'vitest';
import type { LocalDoc, LocalKb } from '@note/sync';
import { trashDocsCounts } from './trashView.ts';

const kb = (id: string, deletedAt: number | null): LocalKb => ({
  id,
  title: id,
  description: '',
  icon: null,
  sortOrder: 0,
  pinned: false,
  createdAt: 1,
  updatedAt: 1,
  deletedAt,
  serverRev: 1,
  dirty: false,
  localEditSeq: 0,
  neverSynced: false,
});

const doc = (id: string, kbId: string, deletedAt: number | null): LocalDoc => ({
  id,
  kbId,
  parentId: null,
  title: id,
  content: '',
  icon: null,
  sortOrder: 0,
  pinned: false,
  createdAt: 1,
  clientCreatedAt: 1,
  updatedAt: 1,
  deletedAt,
  conflictOf: null,
  attachmentIds: [],
  serverRev: 1,
  dirty: false,
  localEditSeq: 0,
  neverSynced: false,
});

describe('回收站文档计数', () => {
  it('知识库在回收站时不重复计入其中的文档行', () => {
    expect(trashDocsCounts([kb('k1', 10), kb('k2', null)], [doc('d1', 'k1', 12), doc('d2', 'k2', 13), doc('d3', 'k2', null)])).toEqual({
      kbs: 1,
      docs: 1,
    });
  });

  it('普通笔记与未删除文档不计入', () => {
    expect(trashDocsCounts([kb('k1', null)], [doc('d1', 'k1', null)])).toEqual({ kbs: 0, docs: 0 });
    expect(trashDocsCounts([], [])).toEqual({ kbs: 0, docs: 0 });
  });
});
