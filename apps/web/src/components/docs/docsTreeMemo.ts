/** 文档树 memo 比较器：内容/附件/同步状态变化不改变树输出时跳过整棵树重渲染。 */
import type { LocalDoc } from '@note/sync';
import type { DocsSortKey } from '../../domain/docs/kbView.ts';
import type { DocsActions } from '../../hooks/useDocsActions.ts';
import type { DocsTreeUiState } from '../../hooks/useDocsTree.ts';

export interface DocsTreeProps {
  kbId: string;
  docs: readonly LocalDoc[];
  sortKey: DocsSortKey;
  currentDocId: string | null;
  /** 搜索时仅显示命中 + 祖先链（自动展开）；null = 非搜索 */
  visibleIds: Set<string> | null;
  treeState: DocsTreeUiState;
  actions: DocsActions;
  onNavigate: (hash: string) => void;
  onOpenMove: (doc: LocalDoc) => void;
  /** 非手动排序下拖动落下后切回手动排序（同步写本机偏好） */
  onSortModeChange: (key: DocsSortKey) => void;
}

/** 树结构、标题、排序、置顶、图标均未变则输出一致 */
function sameTreeDocs(a: readonly LocalDoc[], b: readonly LocalDoc[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i]!;
    const y = b[i]!;
    if (x === y) continue;
    if (
      x.id !== y.id ||
      x.kbId !== y.kbId ||
      x.parentId !== y.parentId ||
      x.sortOrder !== y.sortOrder ||
      x.title !== y.title ||
      x.updatedAt !== y.updatedAt ||
      x.createdAt !== y.createdAt ||
      x.pinned !== y.pinned ||
      x.icon !== y.icon ||
      x.deletedAt !== y.deletedAt
    ) {
      return false;
    }
  }
  return true;
}

export function sameTreeProps(prev: DocsTreeProps, next: DocsTreeProps): boolean {
  if (prev.kbId !== next.kbId || prev.sortKey !== next.sortKey || prev.currentDocId !== next.currentDocId) return false;
  if (
    prev.treeState !== next.treeState ||
    prev.actions !== next.actions ||
    prev.onNavigate !== next.onNavigate ||
    prev.onOpenMove !== next.onOpenMove ||
    prev.onSortModeChange !== next.onSortModeChange
  ) {
    return false;
  }
  const a = prev.visibleIds;
  const b = next.visibleIds;
  if (a !== b) {
    if (a === null || b === null || a.size !== b.size) return false;
    for (const id of a) if (!b.has(id)) return false;
  }
  return sameTreeDocs(prev.docs, next.docs);
}

