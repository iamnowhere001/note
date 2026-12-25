/** 编辑态引用上下文（M88-04）：由 DocPage 从本地 docs / notes 镜像组装，供内链装饰、嵌入卡片与选择器共用。 */
import type { LocalDoc, LocalNote } from '@note/sync';

export interface EditorRefLinks {
  notes: readonly LocalNote[];
  docs: readonly LocalDoc[];
  noteById: ReadonlyMap<string, LocalNote>;
  resolveDocHref: (id: string, slug: string | null) => string | null;
  resolveDocTitle: (id: string) => string | null;
  onOpenNote: (id: string) => void;
  onOpenDoc: (id: string, slug: string | null) => void;
}
