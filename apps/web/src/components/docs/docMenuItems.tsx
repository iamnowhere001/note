/** 文档「更多」菜单构建（自 DocPage 拆出，控制单文件行数）：专注 / 打字机 / AI 摘要 / 快捷键 / 复制链接 / 导出 / 移动 / 历史 / 删除。 */
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { findShortcutRow, platformFromNavigator, shortcutRowText } from '../../domain/shortcuts/catalog.ts';
import { IconDownload, IconHistory, IconKeyboard, IconLink, IconMove, IconTrash } from '../icons/Icon.tsx';
import type { DocsMenuItem } from './DocsMenu.tsx';

interface Args {
  focusMode: boolean;
  onToggleFocus: () => void;
  typewriter: boolean;
  onToggleTypewriter: () => void;
  digestItem: DocsMenuItem | null;
  onShortcuts: () => void;
  onCopyLink: () => void;
  onExport: () => void;
  onMove: () => void;
  onHistory: () => void;
  onDelete: () => void;
}

export function buildDocMenuItems({
  focusMode,
  onToggleFocus,
  typewriter,
  onToggleTypewriter,
  digestItem,
  onShortcuts,
  onCopyLink,
  onExport,
  onMove,
  onHistory,
  onDelete,
}: Args): DocsMenuItem[] {
  // 当前平台键帽（速查目录单一事实来源；Windows 的专注 / 打字机键位与 mac 不同）
  const shortcutPlatform = platformFromNavigator(typeof navigator === 'undefined' ? '' : navigator.platform || navigator.userAgent || '');
  const shortcutHint = (rowId: string): string | undefined => {
    const row = findShortcutRow(rowId);
    return row ? shortcutRowText(row, shortcutPlatform) : undefined;
  };
  return [
    {
      key: 'focus',
      meta: shortcutHint('docs-focus'),
      label: DOCS_COPY.docsFocusMode,
      radio: true,
      checked: focusMode,
      onSelect: onToggleFocus,
    },
    {
      key: 'typewriter',
      meta: shortcutHint('docs-typewriter'),
      label: DOCS_COPY.docsTypewriter,
      radio: true,
      checked: typewriter,
      onSelect: onToggleTypewriter,
    },
    ...(digestItem ? [digestItem] : []),
    {
      key: 'shortcuts',
      label: DOCS_COPY.docsShortcuts,
      icon: <IconKeyboard size={16} />,
      onSelect: onShortcuts,
    },
    {
      key: 'copy',
      label: DOCS_COPY.docsTreeCopyLink,
      icon: <IconLink size={16} />,
      onSelect: onCopyLink,
    },
    { key: 'export', label: DOCS_COPY.docsExportDoc, icon: <IconDownload size={16} />, onSelect: onExport },
    { key: 'move', label: DOCS_COPY.docsTreeMove, icon: <IconMove size={16} />, onSelect: onMove },
    {
      key: 'history',
      label: DOCS_COPY.docsHistoryTitle,
      icon: <IconHistory size={16} />,
      onSelect: onHistory,
    },
    {
      key: 'delete',
      label: DOCS_COPY.docsDelete,
      icon: <IconTrash size={16} />,
      danger: true,
      onSelect: onDelete,
    },
  ];
}
