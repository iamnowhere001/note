import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COPY, categoryLabel, storageClearedCache, syncStatusText } from './design/copy.ts';
import { RelatedDialogHost } from './components/notes/RelatedDialogHost.tsx';
import { Sidebar } from './components/shell/Sidebar.tsx';
import { TopBar } from './components/shell/TopBar.tsx';
import { TagCrumbMenu } from './components/tags/TagCrumbMenu.tsx';
import { HomePageMenu } from './components/notes/HomePageMenu.tsx';
import { Composer } from './components/notes/Composer.tsx';
import { ComposerDock } from './components/notes/ComposerDock.tsx';
import { scrollPageTop } from './app/scroll.ts';
import { SmartPrefsProvider } from './components/notes/SmartPrefs.tsx';
import { RichCandidatesProvider } from './components/rich/RichCandidates.tsx';
import { SearchOverlay } from './components/shell/SearchOverlay.tsx';
import { FallbackNotice, StorageFullBanner } from './components/shell/NoticeBanners.tsx';
import { ToastView, type ToastState } from './components/ui/Toast.tsx';
import { TagView } from './views/TagView.tsx';
import { HomeView } from './views/HomeView.tsx';
import { dateHash, parseHash, viewKeyOf, weeklyHash, type Route } from './app/router.ts';
import { DocsRoute } from './app/DocsRoute.tsx';
import { CognitiveMapView, CapsulesView, ConflictView, HistoryDialog, LearnView, OnThisDayView, RandomView, ReviewView, SettingsView, StatsView, TagDialog, TopicView, TrashView, UpdateIndicator, WeeklyView } from './app/lazyViews.ts';
import { useTheme } from './hooks/useTheme.ts';
import { useFontPrefs } from './hooks/useFontPrefs.ts';
import { watchTodayReview } from './domain/review/reviewStatus.ts';
import { pushReviewStatus } from './app/reviewStatusBridge.ts';
import { buildSettingsCallbacks } from './app/settingsActions.ts';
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
import { useHomePage } from './hooks/useHomePage.ts';
import { useSync } from './hooks/useSync.ts';
import { useFocusNote } from './hooks/useFocusNote.ts';
import { flushAttachments } from './store/attachments.ts';
import { clearAttachmentCache } from './domain/transfer/attachment-blobs.ts';
import { attachmentMetaOf, isAttachmentReady } from './domain/transfer/attachment-registry.ts';
import { readTagMeta } from './domain/tags/tagMeta.ts';
import { searchLocalNotes } from './store/localSearch.ts';
import { useTopics } from './hooks/useTopics.ts';
import { listConflicts } from './domain/notes/conflicts.ts';
import type { BootPhase } from './app/bootstrap.ts';
import type { WebNoteStore } from './store/web-store.ts';
import { useStableTagTree } from './hooks/useStableTagTree.ts';
import { computeStats, dataSummaryOf, dateKey, findTagNode, notesOnDate, tagAncestors, tagCounts } from './domain/notes/view.ts';
import { heatmap } from './domain/notes/heat.ts';
import { capsuleClock, sealedNotes, visibleNotes } from './domain/notes/capsules.ts';
import { filterByCategory, countByCategory } from './domain/notes/categoryFilter.ts';
import { onThisDayCount, onThisDayGroups } from './domain/notes/onThisDay.ts';
import { subscribeHistoryDialog } from './domain/notes/historyOpen.ts';
import { useSidebarDrawer, useViewScrollReset } from './hooks/useAppChrome.ts';
import { useFreshNote } from './hooks/useFreshNote.ts';
import { useNoteHistory } from './hooks/useNoteHistory.ts';
import { useNotesSnapshot } from './hooks/useNotesSnapshot.ts';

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
  return <AppInner key={epoch} store={current} bootPhase={props.bootPhase} bootReason={props.bootReason} shareText={props.shareText} onStoreSwitch={onStoreSwitch} />;
}

function AppInner({ store, bootPhase, shareText, onStoreSwitch }: Props & { onStoreSwitch: (next: WebNoteStore) => void }) {
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));
  const [now, setNow] = useState(() => Date.now());
  const [searchOpen, setSearchOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [focusTick, setFocusTick] = useState(0);
  const { placeholderIndex, freshId, onNoteCreated } = useFreshNote();
  // 桌面指针设备：打开首页即把光标放进输入台（触屏不自动聚焦，避免一进页面就弹键盘）
  const [finePointer] = useState(() => typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  const [sharePrefill, setSharePrefill] = useState<string | null>(shareText ?? null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [historyNoteId, setHistoryNoteId] = useState<string | null>(null);
  const [storageFull, setStorageFull] = useState(false);
  const toastTimer = useRef<number | null>(null);
  const isDesktop = store.kind === 'desktop';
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

  const sync = useSync({
    store,
    refresh,
    showToast,
    flushAttachments,
    isAttachmentReady,
    attachmentMeta: attachmentMetaOf,
    openConflicts: () => navigate('#/conflicts'),
  });
  const {
    engine, baseUrl, setBaseUrl, syncEnabled, setSyncEnabled, sessionChecked, refreshSession,
    email, setEmail, online, syncing, progress: syncProgress, lastSyncAt, setLastSyncAt,
    protocolTooOld, setProtocolTooOld, syncError, setSyncError, devices, setDevices,
    lastBackupAt, backups, backupRunning, refreshBackups, backupNow, runSync, scheduleSync,
  } = sync;

  const notes = useNotesSnapshot(store, version);
  // 分钟时钟只在跨过某个胶囊解锁时刻时改变代表值；无胶囊时恒为 0，避免每分钟重算可见集与全部派生统计
  const capsuleNow = useMemo(() => capsuleClock(notes, now), [notes, now]);
  const dayNow = useMemo(() => {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }, [now]);
  // 时间胶囊（M8-02）：到期前所有读取面都只看到可见笔记；封存的单独用于管理页/提示
  const visible = useMemo(() => visibleNotes(notes, capsuleNow), [notes, capsuleNow]);
  const sealedActive = useMemo(
    () => sealedNotes(notes, capsuleNow).filter((n) => n.deletedAt === null),
    [notes, capsuleNow],
  );
  const visibleActiveCount = useMemo(() => visible.filter((n) => n.deletedAt === null).length, [visible]);
  const tags = useMemo(() => tagCounts(visible), [visible]);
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
  const heat = useMemo(() => heatmap(visible, dayNow, 365), [visible, dayNow]);
  const onThisDay = useMemo(() => onThisDayGroups(visible, dayNow), [visible, dayNow]);
  const onThisDayTotal = useMemo(() => onThisDayCount(onThisDay), [onThisDay]);
  const pending = useMemo(
    () =>
      notes.filter((n) => n.dirty).length +
      store.listPending().filter((p) => p.kind === 'delete').length +
      (store.getSetting()?.dirty ? 1 : 0),
    [notes, store, version],
  );

  // 路由
  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash(location.hash));
      setSidebarOpen(false);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  // 设置是覆盖在应用之上的弹窗：记住打开前的视图与 hash，关闭后原样回到那里
  const settingsOpen = route.view === 'settings';
  const lastView = useRef<{ route: Route; hash: string }>({ route: { view: 'all', tagKey: null, focusId: null, topicId: null, dateKey: null, weekKey: null, categoryKey: null, learnId: null }, hash: '#/' });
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
  const { createNote, onPin, onEdit, onDelete, onDeleteMany, onAddTagMany, onRestore, onDeleteForever, onEmptyTrash, onResolveConflict, onTag } = useNoteActions({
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
  const onSelectDate = useCallback((date: string | null) => navigate(date === null ? '#/' : dateHash(date)), [navigate]);

  useShortcuts({ navigate, setSearchOpen, setFocusTick });
  useCaptureInbox({ createNote, tags });
  useCaptureShortcutSync();

  // 设置回调
  const baseUrlRef = useRef(baseUrl);
  baseUrlRef.current = baseUrl;
  const settingsCb = buildSettingsCallbacks({
    store, engine, baseUrlRef, setBaseUrl,
    setSyncEnabled, refreshSession,
    setEmail, setDevices, setProtocolTooOld, setSyncError, setLastSyncAt,
    setTheme: setThemeState, runSync, refresh, scheduleSync, showToast,
    backupNow, refreshBackups,
    onStoreSwitch,
    clearImageCache: () => {
      const cleared = store.clearImageCache();
      return clearAttachmentCache().then((n) => { refresh(); return cleared + n; });
    },
  });

  // —— 视图数据 ——
  const activeDate = base.view === 'all' ? base.dateKey : null;
  const activeCategory = base.view === 'all' ? base.categoryKey : null;
  const todayKey = dateKey(dayNow);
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
  const { pinned, timeline, groups } = home.list;
  const isEmpty = useMemo(() => !notes.some((n) => n.deletedAt === null), [notes]);
  const trashedCount = useMemo(() => notes.filter((n) => n.deletedAt !== null).length, [notes]);

  // 版本历史弹窗（M6-07）：打开时读取本机历史，恢复也走普通编辑（会自动把当前正文存为旧版本）
  const historyNote = historyNoteId !== null ? (notes.find((n) => n.id === historyNoteId) ?? null) : null;
  const { entries: historyEntries, loading: historyLoading } = useNoteHistory(store, historyNoteId, version);

  const searchLocal = useCallback((query: string) => searchLocalNotes(store, visible, query), [store, visible]);
  const topicState = useTopics({ engine, store, version, refresh, scheduleSync, showToast, navigate, activeTopicId: base.view === 'topic' ? base.topicId : null, search: searchLocal });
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
    <SmartPrefsProvider><RichCandidatesProvider tags={tags} mentionNotes={mentionNotes}><div className="flex min-h-screen">
      {macDesktop && <div className="macos-drag-strip" data-tauri-drag-region aria-hidden="true" />}
      {!kbChrome && <Sidebar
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
        inert={settingsOpen}
        onNavigate={navigate}
        onSync={() => void runSync()}
        onClose={closeSidebar}
        onSelectDate={onSelectDate}
        onTagAction={tagActions.onOpen}
        onSortSave={tagActions.onSortSave}
        onTopicRename={topicState.renameTopic}
        onTopicDelete={topicState.deleteTopic}
      />}

      <div className="flex min-w-0 flex-1 flex-col" inert={settingsOpen || undefined}>
        <TopBar
          statusText={statusText}
          syncError={syncError}
          showError={email !== null}
          crumbs={crumbs}
          title={base.view === 'all' && crumbs === undefined ? COPY.navAll : undefined}
          titleMenu={base.view === 'all' && crumbs === undefined ? <HomePageMenu sort={home.sort} {...home.menu} exportDisabled={home.menu.exportCount === 0} /> : null}
          crumbMenu={base.view === 'tag' ? <TagCrumbMenu node={activeTagNode} prefs={tagPage.tagPrefs} menu={tagPage.menu} onAction={tagActions.onOpen} /> : null}
          updateEntry={isDesktop ? <Suspense fallback={null}><UpdateIndicator /></Suspense> : null}
          minimal={base.view !== 'all' && base.view !== 'tag'}
          hideMenu={kbChrome}
          onOpenSidebar={() => setSidebarOpen(true)}
          onHome={() => navigate('#/')}
          onCrumb={(key) => navigate(`#/tags/${encodeURIComponent(key)}`)}
          onSearch={() => setSearchOpen(true)}
        />

        {bootPhase === 'fallback' && <FallbackNotice />}
        {storageFull && (
          <StorageFullBanner
            onExport={() => void settingsCb.exportData()}
            onClearCache={() => {
              const cleared = store.clearImageCache();
              void clearAttachmentCache().then((n) => {
                refresh();
                showToast(storageClearedCache(cleared + n));
              });
            }}
          />
        )}

        <main className={`mx-auto w-full ${kbChrome ? 'max-w-[1520px]' : base.view === 'docs' ? 'max-w-[1360px]' : base.view === 'map' ? 'max-w-[1180px]' : 'max-w-[760px]'} flex-1 px-4 pb-28 ${kbChrome ? 'md:pl-4 md:pr-8' : 'md:px-8'}`}>
          <Suspense fallback={<p className="empty-state" role="status">{COPY.pageLoading}</p>}><div key={viewKey} className="view-in">
            {base.view === 'all' && (
              <HomeView
                activeDate={activeDate}
                activeCategory={activeCategory}
                todayKey={todayKey}
                shownCount={shownNotes.length}
                pinned={pinned}
                timeline={timeline}
                groups={groups}
                dayNow={dayNow}
                freshId={freshId}
                focusId={route.focusId}
                isEmpty={isEmpty}
                trashedCount={trashedCount}
                visibleActiveCount={visibleActiveCount}
                sealedCount={sealedActive.length}
                onThisDayTotal={onThisDayTotal}
                actions={actions}
                onNavigate={navigate}
                {...home.view}
                tags={tags}
                composer={
                  (activeDate === null || activeDate === todayKey) && (
                    <ComposerDock>
                      <Composer
                        onSubmit={createNote}
                        onError={showToast}
                        placeholderIndex={placeholderIndex}
                        focusTick={focusTick}
                        tags={tags}
                        mentionNotes={mentionNotes}
                        prefill={sharePrefill}
                        onPrefillConsumed={onPrefillConsumed}
                        autoFocus={finePointer}
                      />
                    </ComposerDock>
                  )
                }
              />
            )}

            {base.view === 'tag' && base.tagKey !== null && (
              <TagView
                key={base.tagKey}
                tagKey={base.tagKey}
                tagName={activeTagName ?? base.tagKey}
                node={activeTagNode}
                allNotes={visible}
                now={now}
                {...tagPage.view}
                onCreate={createNote}
                onError={showToast}
                tags={tags}
                mentionNotes={mentionNotes}
                placeholderIndex={placeholderIndex}
                focusTick={focusTick}
                onOpenTag={(key) => navigate(`#/tags/${encodeURIComponent(key)}`)}
                focusId={route.focusId}
                onAddTagMany={onAddTagMany}
                {...actions}
              />
            )}

            {base.view === 'topic' && base.topicId !== null && (
              <TopicView
                topicId={base.topicId}
                topics={topicState.topics}
                search={searchLocal}
                now={now}
                onTag={onTag}
                onBack={() => navigate('#/')}
              />
            )}

            {base.view === 'review' && (
              <ReviewView
                notes={shownNotes}
                now={now}
                userKey={email ?? 'local'}
                onLocate={(id) => navigate(`#/note/${encodeURIComponent(id)}`)}
                onCreate={createNote}
                {...actions}
              />
            )}
            {base.view === 'weekly' && (
              <WeeklyView
                notes={visible}
                now={now}
                userKey={email ?? 'local'}
                weekKey={base.weekKey}
                onWeek={(key) => navigate(weeklyHash(key))}
                onDate={(date) => onSelectDate(date)}
                onLocate={(id) => navigate(`#/note/${encodeURIComponent(id)}`)}
                {...actions}
              />
            )}
            {base.view === 'conflicts' && (
              <ConflictView
                notes={visible}
                onResolve={onResolveConflict}
                onLocate={(id) => navigate(`#/note/${encodeURIComponent(id)}`)}
                onBack={() => navigate('#/')}
              />
            )}
            {base.view === 'random' && <RandomView notes={shownNotes} now={now} onBack={() => navigate('#/')} onCreate={createNote} {...actions} />}
            {base.view === 'map' && <CognitiveMapView notes={visible} now={now} onLocate={(id) => navigate(`#/note/${encodeURIComponent(id)}`)} onWalk={() => navigate('#/random')} onBack={() => navigate('#/')} onTag={onTag} />}
            {base.view === 'learn' && (
              <LearnView
                learnId={base.learnId}
                notes={visible}
                now={now}
                onCreate={createNote}
                onLocate={(id) => navigate(`#/note/${encodeURIComponent(id)}`)}
                onNavigate={navigate}
              />
            )}
            {base.view === 'docs' && <DocsRoute store={store} version={version} route={base} showToast={showToast} onNavigate={navigate} refresh={refresh} />}
            {base.view === 'stats' && <StatsView notes={visible} now={now} onTag={onTag} onDate={onSelectDate} onWrite={() => navigate('#/')} />}
            {base.view === 'capsules' && (
              <CapsulesView
                notes={sealedActive}
                now={now}
                onDelete={onDelete}
                onBack={() => navigate('#/')}
              />
            )}
            {base.view === 'onthisday' && (
              <OnThisDayView
                groups={onThisDay}
                now={now}
                onBack={() => navigate('#/')}
                {...actions}
              />
            )}
            {base.view === 'trash' && (
              <TrashView notes={notes} now={now} store={store} version={version} onRestore={onRestore} onDeleteForever={onDeleteForever} onEmptyTrash={onEmptyTrash} onTag={onTag} refresh={refresh} />
            )}
          </div></Suspense>
        </main>
      </div>

      {settingsOpen && (
        <Suspense fallback={null}>
        <SettingsView
          theme={theme}
          font={font}
          onFont={setFont}
          desktop={isDesktop}
          platform={platform}
          tags={tags}
          summary={dataSummary} notes={notes}
          paused={searchOpen}
          onClose={closeSettings}
          sync={{
            baseUrl, syncEnabled, sessionChecked, email, syncing, progress: syncProgress, lastSyncAt, pending, protocolTooOld, error: syncError, devices,
            lastBackupAt, backups, backupRunning,
          }}
          cb={settingsCb}
        />
        </Suspense>
      )}

      {tagActions.dialog && (
        <Suspense fallback={null}>
          <TagDialog
            request={tagActions.dialog} nodes={tagTree} notes={visible} onClose={tagActions.onClose}
            onEditSubmit={tagActions.onEditSubmit} onMoveSubmit={tagActions.onMoveSubmit}
            onDeleteSubmit={tagActions.onDeleteSubmit} onDeleteNotesSubmit={tagActions.onDeleteNotesSubmit}
          />
        </Suspense>
      )}

      <RelatedDialogHost notes={visible} now={now} actions={actions} paused={historyNoteId !== null || searchOpen} onLocate={(id) => navigate(`#/note/${encodeURIComponent(id)}`)} />

      <SearchOverlay
        open={searchOpen}
        search={searchLocal}
        initialQuery=""
        tags={tags}
        onSaveSearch={(name, query) => {
          const res = topicState.saveTopic(name, query);
          if (res.ok && res.id) navigate(`#/topic/${encodeURIComponent(res.id)}`);
          return res;
        }}
        onClose={() => setSearchOpen(false)}
        onOpenNote={(id) => navigate(`#/note/${encodeURIComponent(id)}`)}
      />

      {historyNote && (
        <Suspense fallback={null}>
        <HistoryDialog
          note={historyNote}
          entries={historyEntries}
          loading={historyLoading}
          onRestore={(content) => {
            onEdit(historyNote.id, content);
            setHistoryNoteId(null);
            showToast(COPY.historyRestored);
          }}
          onClose={() => setHistoryNoteId(null)}
        />
        </Suspense>
      )}

      {toast && <ToastView toast={toast} onDismiss={() => setToast(null)} />}
    </div></RichCandidatesProvider></SmartPrefsProvider>
  );
}
