import type { TagMenuAction } from '../types.ts';
import type { TagNode } from '../domain/notes/view.ts';
import type { TagSort, TagSource, TagViewPrefs } from '../domain/tags/tagView.ts';
import { TagPageMenu } from './TagPageMenu.tsx';

interface MenuProps {
  onSort: (sort: TagSort) => void;
  onSource: (source: TagSource) => void;
  onMultiSelect: () => void;
  onExport: () => void;
  exportCount: number;
}

interface Props {
  node: TagNode | null;
  prefs: TagViewPrefs;
  menu: MenuProps;
  onAction: (key: string, action: TagMenuAction) => void;
}

/** 顶栏面包屑尾部的标签页菜单入口：标签不存在时不渲染 */
export function TagCrumbMenu({ node, prefs, menu, onAction }: Props) {
  if (!node) return null;
  return (
    <TagPageMenu
      node={node}
      prefs={prefs}
      onAction={onAction}
      onSort={menu.onSort}
      onSource={menu.onSource}
      onMultiSelect={menu.onMultiSelect}
      onExport={menu.onExport}
      exportDisabled={menu.exportCount === 0}
    />
  );
}