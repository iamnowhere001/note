/** 笔记多选状态机（全部笔记页 / 标签页共用）：选中集合、全选切换、Esc 退出、复制 / 删除 / 批量加标签入口 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { copyText } from '../app/clipboard.ts';
import { COPY } from '../design/copy.ts';
import { listedSelectedIds, nextSelection, selectionCopyText, type SelectableNote } from '../domain/notes/multiSelect.ts';

export interface NoteMultiSelectArgs {
  /** 当前可见的笔记（决定选择范围与复制时的正文顺序） */
  notes: readonly SelectableNote[];
  multiSelect: boolean;
  onMultiSelectChange: (on: boolean) => void;
  onAddTagMany: (ids: string[], tagName: string) => void;
  onDeleteMany: (ids: string[]) => void;
  /** 复制失败时回调（入口不同：部分页面只静默保持选中，部分页面弹提示） */
  onCopyFailure?: (message: string) => void;
}

export function useNoteMultiSelect({
  notes,
  multiSelect,
  onMultiSelectChange,
  onAddTagMany,
  onDeleteMany,
  onCopyFailure,
}: NoteMultiSelectArgs) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [tagDialogOpen, setTagDialogOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!multiSelect) {
      setSelected(new Set());
      setTagDialogOpen(false);
    }
  }, [multiSelect]);

  useEffect(() => {
    setCopied(false);
  }, [selected.size, multiSelect]);

  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!multiSelect) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role="dialog"]')) {
        onMultiSelectChange(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [multiSelect, onMultiSelectChange]);

  const listedIds = useMemo(() => notes.map((n) => n.id), [notes]);
  const selectedIds = useMemo(() => listedSelectedIds(listedIds, selected), [listedIds, selected]);
  const allSelected = listedIds.length > 0 && selectedIds.length === listedIds.length;
  const hasSelection = selectedIds.length > 0;

  const toggleSelect = useCallback((id: string) => {
    setSelected((prev) => nextSelection(prev, id));
  }, []);

  const toggleAll = useCallback(() => {
    setSelected(allSelected ? new Set<string>() : new Set(listedIds));
  }, [allSelected, listedIds]);

  const copySelected = useCallback(async () => {
    if (selectedIds.length === 0) return;
    if (!(await copyText(selectionCopyText(notes, selectedIds)))) {
      onCopyFailure?.(COPY.tagSelectCopyFailed);
      return;
    }
    setCopied(true);
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(false), 1400);
  }, [notes, selectedIds, onCopyFailure]);

  const deleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    onDeleteMany(selectedIds);
    setSelected(new Set());
    onMultiSelectChange(false);
  }, [selectedIds, onDeleteMany, onMultiSelectChange]);

  const submitTag = useCallback(
    (tagName: string) => {
      if (selectedIds.length === 0) return;
      onAddTagMany(selectedIds, tagName);
    },
    [selectedIds, onAddTagMany],
  );

  return {
    selected,
    selectedIds,
    allSelected,
    hasSelection,
    listedCount: listedIds.length,
    toggleSelect,
    toggleAll,
    copied,
    copySelected,
    deleteSelected,
    tagDialogOpen,
    openTagDialog: () => setTagDialogOpen(true),
    closeTagDialog: () => setTagDialogOpen(false),
    submitTag,
  };
}
