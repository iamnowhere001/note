/**
 * 主视图派生（M101-05 自 App.tsx 拆出）：当前日期/分类/标签的筛选、面包屑与首页分页。
 * 只依赖路由与可见笔记，不持有状态；设置弹窗打开时由调用方传入「记住的上一视图」。
 */
import { useMemo } from 'react';
import { categoryLabel } from '../design/copy.ts';
import { filterByCategory, type NoteCategory } from '../domain/notes/categoryFilter.ts';
import type { LocalNote } from '@note/sync';
import { findTagNode, notesOnDate, tagAncestors, type TagNode } from '../domain/notes/view.ts';
import { useHomePage } from '../hooks/useHomePage.ts';
import type { Route } from './router.ts';

export interface AppViewDataInput {
  base: Route;
  visible: LocalNote[];
  tagTree: TagNode[];
  dayNow: number;
  onAddTagMany: (ids: string[], tag: string) => void;
  onDeleteMany: (ids: string[]) => void;
  showToast: (message: string) => void;
}

export function useAppViewData({ base, visible, tagTree, dayNow, onAddTagMany, onDeleteMany, showToast }: AppViewDataInput) {
  const activeDate = base.view === 'all' ? base.dateKey : null;
  const activeCategory: NoteCategory | null = base.view === 'all' ? base.categoryKey : null;
  const activeTagNode = base.tagKey !== null ? findTagNode(tagTree, base.tagKey) : null;
  const activeTagName = base.tagKey !== null ? (activeTagNode?.name ?? base.tagKey) : null;
  const crumbs = useMemo(() => {
    if (activeDate !== null) return [{ key: activeDate, label: activeDate }];
    if (activeCategory !== null) return [{ key: activeCategory, label: categoryLabel(activeCategory) }];
    if (base.view !== 'tag' || base.tagKey === null) return undefined;
    const segs = (activeTagName ?? base.tagKey).split('/');
    return tagAncestors(base.tagKey).map((key, i) => ({ key, label: segs[i] ?? key }));
  }, [base.view, base.tagKey, activeTagName, activeDate, activeCategory]);
  const shownNotes = useMemo(() => {
    if (activeDate !== null) return notesOnDate(visible, activeDate);
    if (activeCategory !== null) return filterByCategory(visible, activeCategory);
    return visible;
  }, [visible, activeDate, activeCategory]);
  const home = useHomePage({ visible, shownNotes, activeDate, activeCategory, dayNow, onAddTagMany, onDeleteMany, showToast });
  return { activeDate, activeCategory, activeTagNode, activeTagName, crumbs, shownNotes, home };
}