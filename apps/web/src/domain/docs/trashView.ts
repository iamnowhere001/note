/** 回收站文档域纯函数（M176-01）：知识库与文档的待清理计数口径与 TrashDocs 行列表一致。 */
import type { LocalDoc, LocalKb } from '@note/sync';

export interface TrashDocsCounts {
  kbs: number;
  docs: number;
}

/** 已在回收站的知识库不重复计入其文档行（文档随库一起显示） */
export function trashDocsCounts(kbs: readonly LocalKb[], docs: readonly LocalDoc[]): TrashDocsCounts {
  const trashedKbIds = new Set(kbs.filter((k) => k.deletedAt !== null).map((k) => k.id));
  return {
    kbs: trashedKbIds.size,
    docs: docs.filter((d) => d.deletedAt !== null && !trashedKbIds.has(d.kbId)).length,
  };
}
