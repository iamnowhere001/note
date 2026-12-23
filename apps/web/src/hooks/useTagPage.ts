/** 标签页菜单副作用：视图排序偏好本地记忆、多选态与 Markdown 导出。 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { LocalNote } from '@note/sync';
import { exportNotesMarkdown } from '../app/noteExport.ts';
import { tagExportFileName } from '../domain/tags/tagExport.ts';
import {
  filterTagNotes,
  readTagViewPrefs,
  writeTagViewPrefs,
  type TagViewPrefs,
} from '../domain/tags/tagView.ts';

interface Deps {
  tagKey: string | null;
  tagName: string | null;
  visible: LocalNote[];
  onDeleteMany: (ids: string[]) => void;
  showToast: (message: string, actionLabel?: string, action?: () => void) => void;
}

export function useTagPage({ tagKey, tagName, visible, onDeleteMany, showToast }: Deps) {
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

  const exportMarkdown = useCallback(
    (notes: LocalNote[], heading: string, filename: string) => exportNotesMarkdown(notes, heading, filename, showToast),
    [showToast],
  );

  const exportList = useMemo(
    () => (tagKey !== null && tagName !== null ? filterTagNotes(visible, tagKey) : []),
    [tagKey, tagName, visible],
  );
  const exportActiveTag = useCallback(() => {
    if (tagKey === null || tagName === null) return;
    exportMarkdown(exportList, `#${tagName}`, tagExportFileName(tagName, Date.now()));
  }, [tagKey, tagName, exportList, exportMarkdown]);
  return {
    tagPrefs,
    menu: {
      onSort: (sort: TagViewPrefs['sort']) => updatePrefs({ sort }),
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
