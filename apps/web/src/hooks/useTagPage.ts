/** 标签页菜单副作用：视图偏好（排序 / 笔记来源）本地记忆、多选态与 Markdown 导出。 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { LocalNote } from '@note/sync';
import { COPY, exportedTo, tagExported } from '../design/copy.ts';
import { isTauri, tauriInvoke } from '../app/tauri.ts';
import { downloadBytes } from '../domain/transfer/export.ts';
import { renderNotesMarkdown, tagExportFileName } from '../domain/tags/tagExport.ts';
import {
  filterNotesBySource,
  readTagViewPrefs,
  writeTagViewPrefs,
  type TagSource,
  type TagViewPrefs,
} from '../domain/tags/tagView.ts';
import type { TagNode } from '../domain/notes/view.ts';

interface Deps {
  tagKey: string | null;
  tagName: string | null;
  node: TagNode | null;
  visible: LocalNote[];
  onDeleteMany: (ids: string[]) => void;
  showToast: (message: string, actionLabel?: string, action?: () => void) => void;
}

export function useTagPage({ tagKey, tagName, node, visible, onDeleteMany, showToast }: Deps) {
  // 按标签键独立记忆；切换标签的同一帧就读取新标签偏好，不闪回旧值
  const [prefsState, setPrefsState] = useState<{ key: string; prefs: TagViewPrefs }>(() => ({
    key: tagKey ?? '',
    prefs: readTagViewPrefs(tagKey ?? ''),
  }));
  const tagPrefs = prefsState.key === (tagKey ?? '') ? prefsState.prefs : readTagViewPrefs(tagKey ?? '');
  const [multiSelectKey, setMultiSelectKey] = useState<string | null>(null);

  useEffect(() => {
    setMultiSelectKey(null);
  }, [tagKey]);

  const updatePrefs = useCallback(
    (patch: Partial<TagViewPrefs>) => {
      if (tagKey === null) return;
      const next = { ...readTagViewPrefs(tagKey), ...patch };
      writeTagViewPrefs(tagKey, next);
      setPrefsState({ key: tagKey, prefs: next });
    },
    [tagKey],
  );

  // 桌面端走系统保存对话框并在访达显示；Web 端直接下载
  const exportMarkdown = useCallback(
    (notes: LocalNote[], heading: string, filename: string) => {
      try {
        const result = renderNotesMarkdown(notes, heading, { filename, now: Date.now() });
        if (result.count === 0) return;
        const bytes = new TextEncoder().encode(result.markdown);
        if (isTauri()) {
          void tauriInvoke<string>('save_backup', { filename: result.filename, bytes: Array.from(bytes) })
            .then((path) => {
              showToast(exportedTo(path), COPY.revealInFinder, () => {
                void tauriInvoke('reveal_in_finder', { path }).catch(() => showToast(COPY.tagExportFailed));
              });
            })
            .catch(() => showToast(COPY.tagExportFailed));
        } else {
          downloadBytes(bytes, result.filename, 'text/markdown;charset=utf-8');
          showToast(tagExported(result.filename));
        }
      } catch {
        showToast(COPY.tagExportFailed);
      }
    },
    [showToast],
  );

  const source: TagSource = (node?.children.length ?? 0) > 0 ? tagPrefs.source : 'all';
  const exportList = useMemo(
    () => (tagKey !== null && tagName !== null ? filterNotesBySource(visible, tagKey, source) : []),
    [tagKey, tagName, visible, source],
  );
  const exportActiveTag = useCallback(() => {
    if (tagKey === null || tagName === null) return;
    exportMarkdown(exportList, `#${tagName}`, tagExportFileName(tagName, Date.now()));
  }, [tagKey, tagName, exportList, exportMarkdown]);
  return {
    tagPrefs,
    menu: {
      onSort: (sort: TagViewPrefs['sort']) => updatePrefs({ sort }),
      onSource: (next: TagSource) => updatePrefs({ source: next }),
      onMultiSelect: () => setMultiSelectKey(tagKey),
      onExport: exportActiveTag,
      exportCount: exportList.length,
    },
    view: {
      prefs: tagPrefs,
      multiSelect: tagKey !== null && multiSelectKey === tagKey,
      onMultiSelectChange: (on: boolean) => setMultiSelectKey(on ? tagKey : null),
      onDeleteMany,
    },
  };
}