/**
 * App 级派生数据（M101-05 自 App.tsx 拆出）：本地笔记快照 → 可见集 / 标签树 / 统计 / 热力 / 回顾 / 待同步等纯派生。
 * 只做计算与缓存复用，不持有交互状态、不产生副作用。
 */
import { useMemo } from 'react';
import { capsuleClock, sealedNotes, visibleNotes } from '../domain/notes/capsules.ts';
import { countByCategory } from '../domain/notes/categoryFilter.ts';
import { listConflicts } from '../domain/notes/conflicts.ts';
import { onThisDayCount, onThisDayGroups } from '../domain/notes/onThisDay.ts';
import { cachedHeatmap, cachedTagCounts } from '../domain/notes/statsDerived.ts';
import { computeStats, dataSummaryOf, dateKey } from '../domain/notes/view.ts';
import { readTagMeta } from '../domain/tags/tagMeta.ts';
import { useNotesSnapshot } from '../hooks/useNotesSnapshot.ts';
import { useStableTagTree } from '../hooks/useStableTagTree.ts';
import type { WebNoteStore } from '../store/web-store.ts';

export interface AppDerivedInput {
  store: WebNoteStore;
  version: number;
  now: number;
}

export function useAppDerived({ store, version, now }: AppDerivedInput) {
  const notes = useNotesSnapshot(store, version);
  // 分钟时钟只在跨过某个胶囊解锁时刻时改变代表值；无胶囊时恒为 0，避免每分钟重算可见集与全部派生统计
  const capsuleNow = useMemo(() => capsuleClock(notes, now), [notes, now]);
  const dayNow = useMemo(() => {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }, [now]);
  const todayKey = dateKey(dayNow);
  // 时间胶囊（M8-02）：到期前所有读取面都只看到可见笔记；封存的单独用于管理页/提示
  const visible = useMemo(() => visibleNotes(notes, capsuleNow), [notes, capsuleNow]);
  const sealedActive = useMemo(
    () => sealedNotes(notes, capsuleNow).filter((n) => n.deletedAt === null),
    [notes, capsuleNow],
  );
  const visibleActiveCount = useMemo(() => visible.filter((n) => n.deletedAt === null).length, [visible]);
  const tags = cachedTagCounts(visible);
  const dataSummary = useMemo(() => dataSummaryOf(notes), [notes]);
  // @memo 提及候选：当前可见且未删除的笔记，按创建时间倒序（最近优先）
  const mentionNotes = useMemo(
    () =>
      visible
        .filter((n) => n.deletedAt === null)
        .sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? -1 : 1))
        .map((n) => ({ id: n.id, content: n.content })),
    [visible],
  );
  const tagMeta = useMemo(() => {
    void version;
    return readTagMeta(store.getSetting()?.value);
  }, [store, version]);
  const tagTree = useStableTagTree(visible, tags, tagMeta);
  const stats = useMemo(() => computeStats(visible), [visible]);
  const categoryCounts = useMemo(() => countByCategory(visible), [visible]);
  const conflictCount = useMemo(() => listConflicts(visible).length, [visible]);
  const heat = cachedHeatmap(visible, dayNow, 365);
  const onThisDay = useMemo(() => onThisDayGroups(visible, dayNow), [visible, dayNow]);
  const onThisDayTotal = useMemo(() => onThisDayCount(onThisDay), [onThisDay]);
  const pending = useMemo(
    () =>
      notes.filter((n) => n.dirty).length +
      store.listPending().filter((p) => p.kind === 'delete').length +
      (store.getSetting()?.dirty ? 1 : 0),
    [notes, store, version],
  );
  const isEmpty = useMemo(() => !notes.some((n) => n.deletedAt === null), [notes]);
  const trashedCount = useMemo(() => notes.filter((n) => n.deletedAt !== null).length, [notes]);
  return {
    notes,
    capsuleNow,
    dayNow,
    todayKey,
    visible,
    sealedActive,
    visibleActiveCount,
    tags,
    dataSummary,
    mentionNotes,
    tagMeta,
    tagTree,
    stats,
    categoryCounts,
    conflictCount,
    heat,
    onThisDay,
    onThisDayTotal,
    pending,
    isEmpty,
    trashedCount,
  };
}

export type AppDerived = ReturnType<typeof useAppDerived>;