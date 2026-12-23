/** 标签操作副作用：置顶/图标写同步 settings；改名/移动/删除作为普通编辑改写正文并后台同步 */
import { useCallback, useState } from 'react';
import { tagNameKey } from '@note/core';
import type { SyncEngine } from '@note/sync';
import { COPY, tagDeleteNotesToast, tagDeletedToast } from '../design/copy.ts';
import type { TagChange, TagDeleteNotesPlan, TagDeletePlan, TagMovePlan } from '../domain/tags/tagActions.ts';
import {
  clearTagOrder,
  migrateTagMeta,
  readTagMeta,
  removeTagMeta,
  setTagIcon,
  setTagOrders,
  setTagPinned,
  writeTagMeta,
  type TagMetaMap,
} from '../domain/tags/tagMeta.ts';
import type { TagDialogRequest, TagEditPayload, TagMenuAction } from '../types.ts';
import type { WebNoteStore } from '../store/web-store.ts';
import { clearNoteAnnotations } from './useNoteActions.ts';

export interface TagActionDeps {
  engine: SyncEngine;
  store: WebNoteStore;
  refresh: () => void;
  scheduleSync: () => void;
  showToast: (message: string, actionLabel?: string, action?: () => void) => void;
  navigate: (hash: string) => void;
  activeTagKey: string | null;
}

export function useTagActions({
  engine,
  store,
  refresh,
  scheduleSync,
  showToast,
  navigate,
  activeTagKey,
}: TagActionDeps) {
  const [dialog, setDialog] = useState<TagDialogRequest | null>(null);

  const metaOf = useCallback(() => readTagMeta(store.getSetting()?.value), [store]);

  const saveMeta = useCallback(
    (next: TagMetaMap) => {
      const value = writeTagMeta(store.getSetting()?.value, next);
      engine.setSetting(value);
      refresh();
      scheduleSync();
    },
    [engine, refresh, scheduleSync, store],
  );

  const applyChanges = useCallback(
    (changes: readonly TagChange[]): TagChange[] => {
      const applied: TagChange[] = [];
      try {
        for (const change of changes) {
          engine.editNote(change.id, { content: change.after });
          applied.push(change);
        }
      } catch {
        // 写入失败时保留已写入部分，存储空间横幅会提示；不阻塞界面
      }
      return applied;
    },
    [engine],
  );

  const onOpen = useCallback(
    (key: string, action: TagMenuAction) => {
      if (action === 'pin') {
        const meta = metaOf();
        const k = tagNameKey(key);
        saveMeta(setTagPinned(meta, k, !meta[k]?.pinned));
        return;
      }
      setDialog({ kind: action, key });
    },
    [metaOf, saveMeta],
  );

  const onClose = useCallback(() => setDialog(null), []);

  const onEditSubmit = useCallback(
    ({ key, plan, icon }: TagEditPayload) => {
      const fromKey = tagNameKey(key);
      const before = metaOf();
      const sourceIcon = before[fromKey]?.icon ?? null;
      let next = before;
      let targetKey = fromKey;
      let targetHadMeta = false;
      if (plan) {
        applyChanges(plan.changes);
        targetKey = tagNameKey(plan.toName);
        targetHadMeta = targetKey in before;
        next = migrateTagMeta(next, fromKey, targetKey, false);
      }
      // 合并到已有标签且未改图标时保留目标原有图标
      if (!plan || icon !== sourceIcon || !targetHadMeta) next = setTagIcon(next, targetKey, icon);
      saveMeta(next);
      setDialog(null);
      if (plan) navigate(`#/tags/${encodeURIComponent(targetKey)}`);
    },
    [applyChanges, metaOf, navigate, saveMeta],
  );

  const onMoveSubmit = useCallback(
    (plan: TagMovePlan) => {
      applyChanges(plan.changes);
      saveMeta(migrateTagMeta(metaOf(), plan.fromKey, plan.toKey, true));
      setDialog(null);
      navigate(`#/tags/${encodeURIComponent(plan.toKey)}`);
    },
    [applyChanges, metaOf, navigate, saveMeta],
  );

  const onDeleteSubmit = useCallback(
    (plan: TagDeletePlan) => {
      const beforeMeta = metaOf();
      const applied = applyChanges(plan.changes);
      saveMeta(removeTagMeta(beforeMeta, plan.key, plan.includeChildren));
      setDialog(null);
      const active = activeTagKey;
      if (active !== null && (active === plan.key || (plan.includeChildren && active.startsWith(`${plan.key}/`)))) {
        navigate('#/');
      }
      if (applied.length === 0) return;
      showToast(tagDeletedToast(applied.length), COPY.undo, () => {
        try {
          for (const change of applied) {
            const cur = store.getNote(change.id);
            if (cur && cur.content === change.after) engine.editNote(change.id, { content: change.before });
          }
        } catch {
          // 撤销中断时保留已恢复部分
        }
        saveMeta(beforeMeta);
      });
    },
    [activeTagKey, applyChanges, engine, metaOf, navigate, saveMeta, showToast, store],
  );

  const onDeleteNotesSubmit = useCallback(
    (plan: TagDeleteNotesPlan) => {
      const beforeMeta = metaOf();
      const deletedAt = Date.now();
      const applied: string[] = [];
      for (const id of plan.noteIds) {
        try {
          engine.editNote(id, { deletedAt });
          applied.push(id);
        } catch {
          break;
        }
      }
      saveMeta(removeTagMeta(beforeMeta, plan.key, plan.includeChildren));
      setDialog(null);
      const active = activeTagKey;
      if (active !== null && (active === plan.key || (plan.includeChildren && active.startsWith(`${plan.key}/`)))) {
        navigate('#/');
      }
      if (applied.length === 0) return;
      for (const id of applied) clearNoteAnnotations(id);
      showToast(tagDeleteNotesToast(applied.length), COPY.undo, () => {
        try {
          for (const id of applied) {
            const cur = store.getNote(id);
            if (cur && cur.deletedAt === deletedAt) engine.editNote(id, { deletedAt: null });
          }
        } catch {
          // 撤销中断时保留已恢复部分
        }
        saveMeta(beforeMeta);
      });
    },
    [activeTagKey, engine, metaOf, navigate, saveMeta, showToast, store],
  );

  const onSortSave = useCallback(
    (order: Record<string, number> | null) => {
      const before = metaOf();
      const next = order === null ? clearTagOrder(before) : setTagOrders(before, order);
      saveMeta(next);
    },
    [metaOf, saveMeta],
  );

  return { dialog, onOpen, onClose, onEditSubmit, onMoveSubmit, onDeleteSubmit, onDeleteNotesSubmit, onSortSave };
}
