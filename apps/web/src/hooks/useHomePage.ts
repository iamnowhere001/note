/** 全部笔记页菜单副作用：排序偏好本地记忆、多选态与整库 Markdown 导出。 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { LocalNote } from '@note/sync';
import { exportNotesMarkdown } from '../app/noteExport.ts';
import { COPY } from '../design/copy.ts';
import {
  readHomeViewPrefs,
  writeHomeViewPrefs,
  type HomeSort,
  type HomeViewPrefs,
} from '../domain/notes/homeViewPrefs.ts';
import { groupByDay, sortByCreatedDesc } from '../domain/notes/view.ts';
import { groupNotesBySort, splitPinnedBySort } from '../domain/tags/tagView.ts';
import { tagExportFileName } from '../domain/tags/tagExport.ts';

interface Deps {
  /** 可见（未删除、未封存）的全部笔记，用于导出 */
  visible: LocalNote[];
  /** 当前筛选后的笔记集合（全部笔记 / 日期 / 分类） */
  shownNotes: LocalNote[];
  activeDate: string | null;
  activeCategory: string | null;
  dayNow: number;
  onAddTagMany: (ids: string[], tagName: string) => void;
  onDeleteMany: (ids: string[]) => void;
  showToast: (message: string, actionLabel?: string, action?: () => void) => void;
}

export function useHomePage({
  visible,
  shownNotes,
  activeDate,
  activeCategory,
  dayNow,
  onAddTagMany,
  onDeleteMany,
  showToast,
}: Deps) {
  const [prefs, setPrefs] = useState<HomeViewPrefs>(() => readHomeViewPrefs());
  const [multiSelect, setMultiSelect] = useState(false);
  const filterKey = `${activeDate ?? ''}|${activeCategory ?? ''}`;

  useEffect(() => {
    setMultiSelect(false);
  }, [filterKey]);

  const setSort = useCallback((sort: HomeSort) => {
    const next = { sort };
    writeHomeViewPrefs(next);
    setPrefs(next);
  }, []);

  const list = useMemo(() => {
    if (activeDate !== null) {
      const timeline = sortByCreatedDesc(shownNotes);
      return { pinned: [], timeline, groups: groupByDay(timeline, dayNow, true) };
    }
    const { pinned, timeline } = splitPinnedBySort(shownNotes, prefs.sort);
    return { pinned, timeline, groups: groupNotesBySort(timeline, dayNow, prefs.sort) };
  }, [shownNotes, activeDate, dayNow, prefs.sort]);

  const exportAll = useCallback(() => {
    exportNotesMarkdown(visible, COPY.navAll, tagExportFileName(COPY.navAll, Date.now()), showToast);
  }, [visible, showToast]);

  return {
    sort: prefs.sort,
    list,
    menu: {
      onSort: setSort,
      onMultiSelect: () => setMultiSelect(true),
      onExport: exportAll,
      exportCount: visible.length,
    },
    view: {
      multiSelect,
      onMultiSelectChange: setMultiSelect,
      onAddTagMany,
      onDeleteMany,
    },
  };
}