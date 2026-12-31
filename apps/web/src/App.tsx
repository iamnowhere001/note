/**
 * 应用组合根（M101-05 收敛）：只做 store 切换包装、局部状态、副作用 hooks 编排与外壳（侧栏 / 顶栏 / 横幅）渲染；
 * 笔记派生在 app/useAppDerived.ts，主视口与路由视图在 app/AppViewport.tsx，浮层在 app/AppOverlays.tsx。
 */
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { COPY, syncStatusText } from './design/copy.ts';
import { Sidebar } from './components/shell/Sidebar.tsx';
import { TopBar } from './components/shell/TopBar.tsx';
import { TagCrumbMenu } from './components/tags/TagCrumbMenu.tsx';
import { HomePageMenu } from './components/notes/HomePageMenu.tsx';
import { scrollPageTop } from './app/scroll.ts';
import { AppScope } from './app/AppScope.tsx';
import { FallbackNotice, StorageFullBanner } from './components/shell/NoticeBanners.tsx';
import type { ToastState } from './components/ui/Toast.tsx';
import { dateHash, parseHash, viewKeyOf, type Route } from './app/router.ts';
import { UpdateIndicator } from './app/lazyViews.ts';
import { useHashRoute } from './app/useHashRoute.ts';
import { useViewPrefetch } from './app/useViewPrefetch.ts';
import { useTheme } from './hooks/useTheme.ts';
import { useFontPrefs } from './hooks/useFontPrefs.ts';
import { watchTodayReview } from './domain/review/reviewStatus.ts';
import { pushReviewStatus } from './app/reviewStatusBridge.ts';
import { useNoteActions } from './hooks/useNoteActions.ts';
import { useTagActions } from './hooks/useTagActions.ts';
import { useShortcuts } from './hooks/useShortcuts.ts';
import { useReviewReminder } from './hooks/useReviewReminder.ts';
import { useCaptureInbox } from './hooks/useCaptureInbox.ts';
import { useCaptureShortcutSync } from './hooks/useCaptureShortcut.ts';
import { useDesktopLinks } from './hooks/useDesktopLinks.ts';
import { useDesktopUpdateStartup } from './hooks/useDesktopUpdate.ts';
import { isMacDesktop } from './app/desktop.ts';
import { isTauri } from './app/tauri.ts';
import type { SettingsPlatform } from './design/platformCopy.ts';
import { useTagPage } from './hooks/useTagPage.ts';
import { useFocusNote } from './hooks/useFocusNote.ts';
import { searchLocalDocs, searchLocalNotes } from './store/localSearch.ts';
import { useTopics } from './hooks/useTopics.ts';
import type { BootPhase } from './app/bootstrap.ts';
import type { WebNoteStore } from './store/web-store.ts';
import { subscribeHistoryDialog } from './domain/notes/historyOpen.ts';
import { useSidebarDrawer, useViewScrollReset } from './hooks/useAppChrome.ts';
import { useFreshNote } from './hooks/useFreshNote.ts';
import { useNoteHistory } from './hooks/useNoteHistory.ts';
import { useAppDerived } from './app/useAppDerived.ts';
import { useAppViewData } from './app/useAppViewData.ts';
import { useAppSession } from './app/useAppSession.ts';
import { AppViewport } from './app/AppViewport.tsx';
import { AppOverlays } from './app/AppOverlays.tsx';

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

function AppInner({
  store,
  bootPhase,
  shareText,
  onStoreSwitch,
}: Props & { onStoreSwitch: (next: WebNoteStore) => void }) {
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const [now, setNow] = useState(() => Date.now());
  const [searchOpen, setSearchOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [route, setRoute] = useHashRoute(() => setSidebarOpen(false));
  const [focusTick, setFocusTick] = useState(0);
  const { placeholderIndex, freshId, onNoteCreated } = useFreshNote();
  // 桌面指针设备：打开首页即把光标放进输入台（触屏不自动聚焦，避免一进页面就弹键盘）
  const [finePointer] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches,
  );
  const [sharePrefill, setSharePrefill] = useState<string | null>(shareText ?? null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [historyNoteId, setHistoryNoteId] = useState<string | null>(null);
  const [storageFull, setStorageFull] = useState(false);
  const toastTimer = useRef<number | null>(null);
  const isDesktop = store.kind === 'desktop';
  useViewPrefetch(bootPhase === 'ready', isDesktop);
  // 设置页按运行环境区分展示：Tauri 壳为客户端（macOS 单独标明），浏览器为网页版
  const platform: SettingsPlatform = isTauri() ? (isMacDesktop() ? 'macos' : 'desktop') : 'web';
  useEffect(() => store.subscribeStorage(setStorageFull), [store]);
  useEffect(() => subscribeHistoryDialog(setHistoryNoteId), []);
  // 菜单栏「今日是否已回顾」小标记（M7-05）：桌面端把本地记录同步到托盘；Web 端无托盘不做事
  useEffect(() => {
    if (!isTauri()) return;
    return watchTodayReview((done) => {
      void pushReviewStatus(done);
    });
  }, []);
  const [theme, setThemeState] = useTheme();
  const [font, setFont] = useFontPrefs();

  const showToast = useCallback((message: string, actionLabel?: string, action?: () => void) => {
    setToast({ message, actionLabel, action });
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), actionLabel ? 6000 : 3600);
  }, []);

  const navigate = useCallback((hash: string) => {
    if ((location.hash || '#/') === hash) {
      // 再次点击当前已激活的导航（品牌名 / 全部笔记 / 当前标签）：回到页面顶部
      setRoute(parseHash(hash));
      scrollPageTop();
    } else location.hash = hash;
  }, []);

  const { engine, syncView, runSync, scheduleSync, settingsCb, onClearImageCache } = useAppSession({
    store,
    refresh,
    showToast,
    navigate,
    setTheme: setThemeState,
    onStoreSwitch,
  });
  const { email, online, syncing, error: syncError, protocolTooOld, lastSyncAt } = syncView;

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

  // 设置是覆盖在应用之上的弹窗：记住打开前的视图与 hash，关闭后原样回到那里
  const settingsOpen = route.view === 'settings';
  const lastView = useRef<{ route: Route; hash: string }>({
    route: {
      view: 'all',
      tagKey: null,
      focusId: null,
      topicId: null,
      dateKey: null,
      weekKey: null,
      categoryKey: null,
      learnId: null,
    },
    hash: '#/',
  });
  useEffect(() => {
    if (route.view !== 'settings') lastView.current = { route, hash: location.hash || '#/' };
  }, [route]);
  const base = settingsOpen ? lastView.current.route : route;
  const closeSettings = useCallback(() => navigate(lastView.current.hash), [navigate]);
  const activeTagKey = base.view === 'tag' ? base.tagKey : null;
  useDesktopLinks(navigate);
  useDesktopUpdateStartup();
  const macDesktop = isMacDesktop();

  useReviewReminder({ navigate, showToast });

  // 时钟（每 60 秒刷新「今天/昨天」与相对时间）
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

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
  const onSelectDate = useCallback(
    (date: string | null) => navigate(date === null ? '#/' : dateHash(date)),
    [navigate],
  );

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

  const tagPage = useTagPage({ tagKey: activeTagKey, tagName: activeTagName, visible, onDeleteMany, showToast });

  const statusText = syncStatusText({ protocolTooOld, email, online, syncing, pending, lastSyncAt });

  const actions = { onPin, onEdit, onDelete, onTag, canCopyLink: email !== null };
  const syncHint = syncing ? COPY.syncSyncing : !email ? COPY.localOnly : !online ? COPY.offline : COPY.syncNow;
  const syncDisabled = !email || !online || syncing;
  const viewKey = viewKeyOf(base);

  useViewScrollReset(viewKey, base.view === 'all' && base.focusId !== null);
  useSidebarDrawer(sidebarOpen, setSidebarOpen);
  const kbChrome = base.view === 'docs' && typeof base.docsKbId === 'string';
  return (
    <AppScope store={store} version={version} tags={tags} mentionNotes={mentionNotes}>
      <div className={base.view === 'all' || base.view === 'tag' ? 'feed-shell flex' : 'flex min-h-screen'}>
        {macDesktop && <div className="macos-drag-strip" data-tauri-drag-region aria-hidden="true" />}
        {!kbChrome && (
          <Sidebar
            nav={route.view}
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
            syncing={syncing}
            syncDisabled={syncDisabled}
            syncHint={syncHint}
            statusText={statusText}
            statusError={syncError !== null && email !== null}
            updateEntry={
              isDesktop ? (
                <Suspense fallback={null}>
                  <UpdateIndicator />
                </Suspense>
              ) : null
            }
            inert={settingsOpen}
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

        <div className="feed-column flex min-w-0 flex-1 flex-col" inert={settingsOpen || undefined}>
          <TopBar
            statusText={statusText}
            syncError={syncError}
            showError={email !== null}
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

          {bootPhase === 'fallback' && <FallbackNotice />}
          {storageFull && (
            <StorageFullBanner onExport={() => void settingsCb.exportData()} onClearCache={onClearImageCache} />
          )}

          <AppViewport
            base={base}
            route={route}
            viewKey={viewKey}
            kbChrome={kbChrome}
            now={now}
            userKey={email ?? 'local'}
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

        <AppOverlays
          settings={
            settingsOpen
              ? {
                  theme,
                  font,
                  onFont: setFont,
                  desktop: isDesktop,
                  platform,
                  tags,
                  summary: dataSummary,
                  notes,
                  trash: { now, store, version, onRestore, onDeleteForever, onEmptyTrash, onTag, refresh },
                  paused: searchOpen,
                  onClose: closeSettings,
                  sync: { ...syncView, pending },
                  cb: settingsCb,
                }
              : null
          }
          tagDialog={
            tagActions.dialog
              ? {
                  request: tagActions.dialog,
                  nodes: tagTree,
                  notes: visible,
                  onClose: tagActions.onClose,
                  onEditSubmit: tagActions.onEditSubmit,
                  onMoveSubmit: tagActions.onMoveSubmit,
                  onDeleteSubmit: tagActions.onDeleteSubmit,
                  onDeleteNotesSubmit: tagActions.onDeleteNotesSubmit,
                }
              : null
          }
          related={{
            notes: visible,
            now,
            actions,
            paused: historyNoteId !== null || searchOpen,
            onLocate: (id) => navigate(`#/note/${encodeURIComponent(id)}`),
          }}
          tagSuggest={{
            notes: visible,
            tags: tags.map((t) => t.name),
            onAddTag: (id, name) => onAddTagMany([id], name),
          }}
          search={{
            open: searchOpen,
            search: searchLocal,
            searchDocs: (query) => searchLocalDocs(store, query),
            onOpenDoc: (kbId, docId) => navigate(`#/docs/${encodeURIComponent(kbId)}/${encodeURIComponent(docId)}`),
            initialQuery: '',
            tags,
            notes: visible,
            topics: topicState.topics,
            now,
            onSaveSearch: (name, query) => {
              const res = topicState.saveTopic(name, query);
              if (res.ok && res.id) navigate(`#/topic/${encodeURIComponent(res.id)}`);
              return res;
            },
            onClose: () => setSearchOpen(false),
            onOpenNote: (id) => navigate(`#/note/${encodeURIComponent(id)}`),
            onCreateFromQuery: (text) => {
              setSharePrefill(text);
              navigate('#/');
            },
            onCreateNote: (content) => createNote(content),
          }}
          history={
            historyNote
              ? {
                  note: historyNote,
                  entries: historyEntries,
                  loading: historyLoading,
                  onRestore: (content) => {
                    onEdit(historyNote.id, content);
                    setHistoryNoteId(null);
                    showToast(COPY.historyRestored);
                  },
                  onClose: () => setHistoryNoteId(null),
                }
              : null
          }
          toast={toast}
          onDismissToast={() => setToast(null)}
        />
      </div>
    </AppScope>
  );
}
