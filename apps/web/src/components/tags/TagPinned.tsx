import { useCallback, useState } from 'react';
import { COPY } from '../../design/copy.ts';
import type { TagNode } from '../../domain/notes/view.ts';
import { loadPinnedGroupOpen, savePinnedGroupOpen } from '../../domain/tags/tagTreeState.ts';
import type { TagMenuAction } from '../../types.ts';
import { IconChevron } from '../icons/Icon.tsx';
import { TagTree } from './TagTree.tsx';

interface Props {
  /** 已展平的置顶标签（完整路径、无子级）；为空时整块不渲染 */
  nodes: TagNode[];
  activeTag: string | null;
  onSelect: (key: string) => void;
  onTagAction: (key: string, action: TagMenuAction) => void;
}

/** 侧栏「置顶标签」独立分组：小标题可折叠并记住状态；没有置顶标签时不显示 */
export function TagPinned({ nodes, activeTag, onSelect, onTagAction }: Props) {
  const [open, setOpen] = useState(() => loadPinnedGroupOpen());
  const toggle = useCallback(() => {
    setOpen((prev) => {
      const next = !prev;
      savePinnedGroupOpen(next);
      return next;
    });
  }, []);
  if (nodes.length === 0) return null;
  return (
    <section className="tag-pinned" aria-label={COPY.pinnedTagsTitle}>
      <button
        type="button"
        className="tag-pinned-toggle"
        aria-expanded={open}
        aria-controls="tag-pinned-list"
        title={open ? COPY.tagCollapse : COPY.tagExpand}
        onClick={toggle}
      >
        <span>{COPY.pinnedTagsTitle}</span>
        <IconChevron size={13} className={`tag-all-caret${open ? ' is-open' : ''}`} />
      </button>
      {open && (
        <div id="tag-pinned-list" className="tag-pinned-list">
          <TagTree nodes={nodes} activeTag={activeTag} onSelect={onSelect} onTagAction={onTagAction} hidePin />
        </div>
      )}
    </section>
  );
}