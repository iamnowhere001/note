/**
 * 应用组合根（M101-05 收敛）：只做 store 切换包装、局部状态、副作用 hooks 编排与外壳（侧栏 / 顶栏 / 横幅）渲染；
 * 笔记派生在 app/useAppDerived.ts，主视口与路由视图在 app/AppViewport.tsx，浮层在 app/AppOverlays.tsx。
 */
import { Suspense, useCallback, useState } from 'react';
import { COPY } from './design/copy.ts';
import { Sidebar } from './components/shell/Sidebar.tsx';
import { TopBar } from './components/shell/TopBar.tsx';
import { MobilePullSync } from './components/shell/MobilePullSync.tsx';
import { usePullSync } from './hooks/usePullSync.ts';
import { TagCrumbMenu } from './components/tags/TagCrumbMenu.tsx';
import { HomePageMenu } from './components/notes/HomePageMenu.tsx';
import { AppScope } from './app/AppScope.tsx';
import { StorageFullBanner, WebNotices } from './components/shell/NoticeBanners.tsx';
import { UpdateIndicator } from './app/lazyViews.ts';
import { useNoteActions } from './hooks/useNoteActions.ts';
import { useTagActions } from './hooks/useTagActions.ts';
import { useShortcuts } from './hooks/useShortcuts.ts';
import { useCaptureInbox } from './hooks/useCaptureInbox.ts';
import { useCaptureShortcutSync } from './hooks/useCaptureShortcut.ts';
import { useTagPage } from './hooks/useTagPage.ts';
import { useFocusNote } from './hooks/useFocusNote.ts';
import { searchLocalNotes } from './store/localSearch.ts';
import { useTopics } from './hooks/useTopics.ts';
import type { BootPhase } from './app/bootstrap.ts';
import type { WebNoteStore } from './store/web-store.ts';
import { useSidebarDrawer, useViewScrollMemory } from './hooks/useAppChrome.ts';
import { useNoteHistory } from './hooks/useNoteHistory.ts';
import { useAppDerived } from './app/useAppDerived.ts';
import { useAppViewData } from './app/useAppViewData.ts';
import { useAppSession } from './app/useAppSession.ts';
import { viewKeyOf } from './app/router.ts';
import { AppViewport } from './app/AppViewport.tsx';
import { AppOverlays } from './app/AppOverlays.tsx';
import { buildAppOverlaysProps } from './app/appOverlaysProps.ts';
import { buildSyncChrome } from './app/syncChrome.ts';
import { useAppLocalState } from './app/useAppLocalState.ts';
interface Props {
  store: WebNoteStore;
  bootPhase: BootPhase;
  bootReason?: string;
  /** PWA share target 预填文本（首次渲染后交给输入台） */
  shareText?: string;
}
/** 桌面端切换服务器会在运行时换一份本地库：换库时整体重新挂载内部树，让所有 hook 重新绑定新库 */
export default function App(props: Props) {
  const [current, setCurrent] = useState(props.store);
  const [epoch, setEpoch] = useState(0);
  const onStoreSwitch = useCallback((next: WebNoteStore) => {
    setCurrent(next);
    setEpoch((e) => e + 1);
  }, []);
  return (
    <AppInner
      key={epoch}
      store={current}
      bootPhase={props.bootPhase}
      bootReason={props.bootReason}
      shareText={props.shareText}
      onStoreSwitch={onStoreSwitch}
    />
  );
}
type AppInnerProps = Props & { onStoreSwitch: (next: WebNoteStore) => void };
function AppInner({ store, bootPhase, shareText, onStoreSwitch }: AppInnerProps) {
  const {
    version,
    refresh,
    now,
    searchOpen,
    setSearchOpen,
    sidebarOpen,
    setSidebarOpen,
    route,
    nav,
    focusTick,
    setFocusTick,
    placeholderIndex,
    freshId,
    onNoteCreated,
    finePointer,
    sharePrefill,
    setSharePrefill,
    toast,
    setToast,
    showToast,
    historyNoteId,
    setHistoryNoteId,
    storageFull,
    isDesktop,
    platform: os,
    theme,
    setThemeState,
    font,
    setFont,
    navigate,
    settingsOpen: settings,
    base,
    closeSettings,
    macDesktop,
    onSelectDate,
  } = useAppLocalState({ store, bootPhase, shareText });
  const { engine, syncView, runSync, scheduleSync, settingsCb, onClearImageCache } = useAppSession({
    store,
    refresh,
    showToast,
    navigate,
    setTheme: setThemeState,
    onStoreSwitch,
  });
  const derived = useAppDerived({ store, version, now });
  const {
    notes,
    visible,
    tags,
    dataSummary,
    mentionNotes,
    tagTree,
    stats,
    categoryCounts,
    conflictCount,
    heat,
    pending,
    dayNow,
  } = derived;
  // 定位到指定笔记（#/note/:id）：找到高亮，找不到给出明确提示
  useFocusNote({ focusId: route.focusId, version, showToast });
  // —— 本地写操作（永远先写本地，云端在后台追）——
  const {
    createNote,
    onPin,
    onEdit,
    onDelete,
    onDeleteMany,
    onAddTagMany,
    onRestore,
    onDeleteForever,
    onEmptyTrash,
    onResolveConflict,
    onTag,
  } = useNoteActions({
    engine,
    store,
    refresh,
    scheduleSync,
    showToast,
    navigate,
    onCreated: onNoteCreated,
  });
  const onPrefillConsumed = useCallback(() => setSharePrefill(null), []);
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);
  useShortcuts({ navigate, setSearchOpen, setFocusTick });
  useCaptureInbox({ createNote, tags });
  useCaptureShortcutSync();
  // —— 视图数据 ——
  const { activeDate, activeCategory, activeTagNode, activeTagName, crumbs, shownNotes, home } = useAppViewData({
    base,
    visible,
    tagTree,
    dayNow,
    onAddTagMany,
    onDeleteMany,
    showToast,
  });
  // 版本历史弹窗（M6-07）：打开时读取本机历史，恢复也走普通编辑（会自动把当前正文存为旧版本）
  const historyNote = historyNoteId !== null ? (notes.find((n) => n.id === historyNoteId) ?? null) : null;
  const { entries: historyEntries, loading: historyLoading } = useNoteHistory(store, historyNoteId, version);
  const searchLocal = useCallback((query: string) => searchLocalNotes(store, visible, query), [store, visible]);
  const topicState = useTopics({
    engine,
    store,
    version,
    refresh,
    scheduleSync,
    showToast,
    navigate,
    activeTopicId: base.view === 'topic' ? base.topicId : null,
    search: searchLocal,
  });
  // 标签操作（置顶/图标/改名/移动/删除）：正文改写与元数据副作用统一在 hook 内，可中断续传
  const tagActions = useTagActions({
    engine,
    store,
    refresh,
    scheduleSync,
    showToast,
    navigate,
    activeTagKey: base.view === 'tag' ? base.tagKey : null,
  });
  const activeTagKey = base.view === 'tag' ? base.tagKey : null;
  const tagPage = useTagPage({ tagKey: activeTagKey, tagName: activeTagName, visible, onDeleteMany, showToast });
  const syncChrome = buildSyncChrome(syncView, pending, { navigate, runSync });
  const pullSync = usePullSync({ enabled: Boolean(syncView.email && syncView.syncEnabled), onSync: runSync });
  const actions = { onPin, onEdit, onDelete, onTag, canCopyLink: syncView.email !== null };
  const viewKey = viewKeyOf(base);
  useViewScrollMemory(viewKey, base.view === 'all' && base.focusId !== null);
  useSidebarDrawer(sidebarOpen, setSidebarOpen);
  const kbChrome = base.view === 'docs' && typeof base.docsKbId === 'string';
  const overlays = buildAppOverlaysProps({
    settingsOpen: settings,
    theme,
    font,
    setFont,
    isDesktop,
    platform: os,
    tags,
    dataSummary,
    notes,
    visible,
    now,
    store,
    version,
    refresh,
    onRestore,
    onDeleteForever,
    onEmptyTrash,
    onTag,
    searchOpen,
    closeSettings,
    syncView,
    pending,
    settingsCb,
    tagActions,
    tagTree,
    actions,
    historyNoteId,
    navigate,
    searchLocal,
    setSearchOpen,
    setSharePrefill,
    topicState,
    historyNote,
    historyEntries,
    historyLoading,
    onEdit,
    setHistoryNoteId,
    showToast,
    toast,
    setToast,
    onAddTagMany,
    createNote,
  });
  return (
    <AppScope store={store} version={version} tags={tags} mentionNotes={mentionNotes}>
      <MobilePullSync phase={pullSync.phase} offset={pullSync.offset} />
      <div className={base.view === 'all' || base.view === 'tag' ? 'feed-shell flex' : 'flex min-h-screen'}>
        {macDesktop && <div className="macos-drag-strip" data-tauri-drag-region aria-hidden="true" />}
        {!kbChrome && (
          <Sidebar
            nav={nav}
            activeTag={base.view === 'tag' ? base.tagKey : null}
            activeTopicId={base.view === 'topic' ? base.topicId : null}
            topics={topicState.topics}
            conflictCount={conflictCount}
            stats={stats}
            tagTree={tagTree}
            heat={heat}
            activeDate={activeDate}
            activeCategory={activeCategory}
            categoryCounts={categoryCounts}
            open={sidebarOpen}
            syncing={syncView.syncing}
            syncDisabled={syncChrome.syncDisabled}
            syncHint={syncChrome.syncHint}
            statusText={syncChrome.statusText}
            statusError={syncChrome.showError}
            updateEntry={
              isDesktop ? (
                <Suspense fallback={null}>
                  <UpdateIndicator />
                </Suspense>
              ) : null
            }
            inert={settings}
            onNavigate={navigate}
            onSync={() => void runSync()}
            onClose={closeSidebar}
            onSelectDate={onSelectDate}
            onTagAction={tagActions.onOpen}
            onSortSave={tagActions.onSortSave}
            onTopicRename={topicState.renameTopic}
            onTopicDelete={topicState.deleteTopic}
          />
        )}
        <div className="feed-column flex min-w-0 flex-1 flex-col" inert={settings || (sidebarOpen && os === 'android')}>
          <TopBar
            statusText={syncChrome.statusText}
            syncError={syncView.error}
            showError={syncChrome.showError}
            errorActionLabel={syncChrome.errorActionLabel}
            onErrorAction={syncChrome.onErrorAction}
            onSyncStatus={() => navigate('#/settings/sync')}
            crumbs={crumbs}
            title={base.view === 'all' && crumbs === undefined ? COPY.navAll : undefined}
            titleMenu={
              base.view === 'all' && crumbs === undefined ? (
                <HomePageMenu sort={home.sort} {...home.menu} exportDisabled={home.menu.exportCount === 0} />
              ) : null
            }
            crumbMenu={
              base.view === 'tag' ? (
                <TagCrumbMenu
                  node={activeTagNode}
                  prefs={tagPage.tagPrefs}
                  menu={tagPage.menu}
                  onAction={tagActions.onOpen}
                />
              ) : null
            }
            minimal={base.view !== 'all' && base.view !== 'tag'}
            hideMenu={kbChrome}
            onOpenSidebar={() => setSidebarOpen(true)}
            onHome={() => navigate('#/')}
            onCrumb={(key) => navigate(`#/tags/${encodeURIComponent(key)}`)}
            onSearch={() => setSearchOpen(true)}
          />
          <WebNotices email={syncView.email} online={syncView.online} fallback={bootPhase === 'fallback'} />
          {storageFull && (
            <StorageFullBanner onExport={() => void settingsCb.exportData()} onClearCache={onClearImageCache} />
          )}
          <AppViewport
            base={base}
            route={route}
            kbChrome={kbChrome}
            now={now}
            userKey={syncView.email ?? 'local'}
            activeDate={activeDate}
            activeCategory={activeCategory}
            activeTagName={activeTagName}
            activeTagNode={activeTagNode}
            derived={derived}
            shownNotes={shownNotes}
            freshId={freshId}
            placeholderIndex={placeholderIndex}
            focusTick={focusTick}
            sharePrefill={sharePrefill}
            finePointer={finePointer}
            store={store}
            version={version}
            refresh={refresh}
            createNote={createNote}
            actions={actions}
            showToast={showToast}
            navigate={navigate}
            onSelectDate={onSelectDate}
            onPrefillConsumed={onPrefillConsumed}
            onPrefill={setSharePrefill}
            onAddTagMany={onAddTagMany}
            onResolveConflict={onResolveConflict}
            home={home}
            tagPage={tagPage}
            topics={topicState.topics}
            searchLocal={searchLocal}
          />
        </div>
        <AppOverlays {...overlays} />
      </div>
    </AppScope>
  );
}
