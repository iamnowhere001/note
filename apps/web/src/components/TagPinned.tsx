import { COPY } from '../design/copy.ts';
import type { TagNode } from '../domain/notes/view.ts';
import type { TagMenuAction } from '../types.ts';
import { TagTree } from './TagTree.tsx';

interface Props {
  /** 已展平的置顶标签（完整路径、无子级）；为空时整块不渲染 */
  nodes: TagNode[];
  activeTag: string | null;
  onSelect: (key: string) => void;
  onTagAction: (key: string, action: TagMenuAction) => void;
}

/** 侧栏「置顶标签」独立分组：静态小标题 + 扁平置顶列表；没有置顶标签时不显示 */
export function TagPinned({ nodes, activeTag, onSelect, onTagAction }: Props) {
  if (nodes.length === 0) return null;
  return (
    <section className="tag-pinned" aria-label={COPY.pinnedTagsTitle}>
      <div className="side-label tag-pinned-label !px-0">{COPY.pinnedTagsTitle}</div>
      <div className="tag-pinned-list">
        <TagTree nodes={nodes} activeTag={activeTag} onSelect={onSelect} onTagAction={onTagAction} hidePin />
      </div>
    </section>
  );
}