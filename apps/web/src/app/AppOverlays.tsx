/**
 * 浮层宿主（M101-05 自 App.tsx 拆出）：设置弹窗、标签操作弹窗、相关笔记对读、搜索浮层、历史版本弹窗与 Toast。
 * 只负责开关与透传 props；每块 props 用组件自身的 `ComponentProps` 推导，数据与回调整理仍在 App.tsx 完成。
 */
import { lazy, Suspense, type ComponentProps } from 'react';
import { RelatedDialogHost } from '../components/notes/RelatedDialogHost.tsx';
import { TagSuggestHost } from '../components/notes/TagSuggestHost.tsx';
import { ToastView, type ToastState } from '../components/ui/Toast.tsx';
import { HistoryDialog, SettingsView, TagDialog } from './lazyViews.ts';
import { loadSearchOverlay } from './searchPreload.ts';

const SearchOverlay = lazy(() => loadSearchOverlay().then((m) => ({ default: m.SearchOverlay })));

export interface AppOverlaysProps {
  /** null = 设置弹窗未打开；打开时由 App.tsx 组装完整 props */
  settings: ComponentProps<typeof SettingsView> | null;
  tagDialog: ComponentProps<typeof TagDialog> | null;
  related: ComponentProps<typeof RelatedDialogHost>;
  tagSuggest: ComponentProps<typeof TagSuggestHost>;
  search: ComponentProps<typeof SearchOverlay>;
  history: ComponentProps<typeof HistoryDialog> | null;
  toast: ToastState | null;
  onDismissToast: () => void;
}

export function AppOverlays({ settings, tagDialog, related, tagSuggest, search, history, toast, onDismissToast }: AppOverlaysProps) {
  return (
    <>
      {settings && (
        <Suspense fallback={null}>
          <SettingsView {...settings} />
        </Suspense>
      )}
      {tagDialog && (
        <Suspense fallback={null}>
          <TagDialog {...tagDialog} />
        </Suspense>
      )}
      <RelatedDialogHost {...related} />
      <TagSuggestHost {...tagSuggest} />
      {search.open && (
        <Suspense fallback={null}>
          <SearchOverlay {...search} />
        </Suspense>
      )}
      {history && (
        <Suspense fallback={null}>
          <HistoryDialog {...history} />
        </Suspense>
      )}
      {toast && <ToastView toast={toast} onDismiss={onDismissToast} />}
    </>
  );
}