import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SyncEngine, AuthError, ProtocolError, type SyncNotice, type SyncTransport } from '@note/sync';
import { tagNameKey, uuidv7 } from '@note/core';
import { COPY, storageClearedCache } from './copy.ts';
import { Sidebar } from './components/Sidebar.tsx';
import { TopBar } from './components/TopBar.tsx';
import { Composer } from './components/Composer.tsx';
import { MemoList } from './components/MemoList.tsx';
import { SearchOverlay } from './components/SearchOverlay.tsx';
import { FallbackNotice, StorageFullBanner } from './components/NoticeBanners.tsx';
import { ToastView, type ToastState } from './components/Toast.tsx';
import { ReviewView } from './views/ReviewView.tsx';
import { RandomView } from './views/RandomView.tsx';
import { StatsView } from './views/StatsView.tsx';
import { TrashView } from './views/TrashView.tsx';
import { TagView } from './views/TagView.tsx';
import { SettingsView } from './views/SettingsView.tsx';
import { parseHash, readStored, type Route } from './router.ts';
import { useTheme } from './useTheme.ts';
import { buildSettingsCallbacks } from './settingsActions.ts';
import { useNoteActions } from './useNoteActions.ts';
import type { BootPhase } from './bootstrap.ts';
import type { WebNoteStore } from './web-store.ts';
import type { TagRenamePlan } from './tagRename.ts';
import { deviceIdOf, fetchMe, makeTransport, type DeviceInfo } from './api.ts';
import {
  buildTagTree, computeStats, filterByTag, findTagNode, groupByDay, heatmap, splitPinned, tagCounts,
} from './view.ts';

interface Props {
  store: WebNoteStore;
  bootPhase: BootPhase;
  bootReason?: string;
}

export default function App({ store, bootPhase }: Props) {
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));
  const [now, setNow] = useState(() => Date.now());
  const [searchOpen, setSearchOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [focusTick, setFocusTick] = useState(0);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [storageFull, setStorageFull] = useState(false);
  const toastTimer = useRef<number | null>(null);
  const isDesktop = store.kind === 'desktop';
  useEffect(() => store.subscribeStorage(setStorageFull), [store]);
  const [theme, setThemeState] = useTheme();
  const [baseUrl, setBaseUrlState] = useState<string>(() => readStored('note.serverBase', ''));
  const [email, setEmail] = useState<string | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(() => store.getMeta().lastSyncAt);
  const [protocolTooOld, setProtocolTooOld] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [devices, setDevices] = useState<DeviceInfo[]>([]);

  const baseUrlRef = useRef(baseUrl);
  baseUrlRef.current = baseUrl;
  const emailRef = useRef<string | null>(email);
  emailRef.current = email;

  const showToast = useCallback((message: string, actionLabel?: string, action?: () => void) => {
    setToast({ message, actionLabel, action });
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), actionLabel ? 6000 : 3600);
  }, []);

  const noticeRef = useRef<(n: SyncNotice) => void>(() => undefined);
  noticeRef.current = (n) => {
    if (n.type === 'conflict') showToast(COPY.conflictHint);
    else if (n.type === 'gone') showToast('这张卡片已在其他设备上被删除并清理；本地修改已保存为冲突副本。');
    else if (n.type === 'invalid') showToast(`有一条修改暂时无法同步到云端：${n.reason}`);
  };

  const transportRef = useRef<SyncTransport | null>(null);
  if (!transportRef.current) transportRef.current = makeTransport(() => baseUrlRef.current);
  const engineRef = useRef<SyncEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new SyncEngine({
      store,
      transport: transportRef.current,
      deviceId: deviceIdOf(),
      newId: () => uuidv7(),
      onNotice: (n) => noticeRef.current(n),
    });
  }
  const engine = engineRef.current;

  const notes = useMemo(() => {
    void version;
    return store.listNotes();
  }, [store, version]);
  const tags = useMemo(() => tagCounts(notes), [notes]);
  const tagTree = useMemo(() => buildTagTree(notes), [notes]);
  const stats = useMemo(() => computeStats(notes), [notes]);
  const heat = useMemo(() => heatmap(notes, now, 365), [notes, now]);
  const pending = notes.filter((n) => n.dirty).length + (store.getSetting()?.dirty ? 1 : 0);

  // —— 同步 ——
  const syncingRef = useRef(false);
  const runSync = useCallback(async () => {
    if (isDesktop || syncingRef.current || !emailRef.current || !navigator.onLine) return;
    syncingRef.current = true;
    setSyncing(true);
    setSyncError(null);
    try {
      await engine.syncOnce();
      setLastSyncAt(Date.now());
      setProtocolTooOld(false);
      refresh();
    } catch (err) {
      if (err instanceof AuthError) {
        setEmail(null);
        setSyncError('登录已失效，请重新登录');
      } else if (err instanceof ProtocolError) {
        setProtocolTooOld(true);
        setSyncError(COPY.syncOldClient);
      } else {
        setSyncError('网络异常，稍后会自动重试');
      }
    } finally {
      syncingRef.current = false;
      setSyncing(false);
      refresh();
    }
  }, [engine, refresh, isDesktop]);

  const scheduleTimer = useRef<number | null>(null);
  const scheduleSync = useCallback(() => {
    if (!emailRef.current) return;
    if (scheduleTimer.current !== null) window.clearTimeout(scheduleTimer.current);
    scheduleTimer.current = window.setTimeout(() => void runSync(), 450);
  }, [runSync]);

  // 启动：恢复会话（Cookie）；桌面本地模式不发任何网络请求
  useEffect(() => {
    if (isDesktop) return;
    let cancelled = false;
    fetchMe(baseUrlRef.current).then((me) => {
      if (!cancelled && me) {
        setEmail(me.email);
        setLastSyncAt(store.getMeta().lastSyncAt);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [store, isDesktop]);

  // 登录成功后立即同步
  useEffect(() => {
    if (email) void runSync();
  }, [email, runSync]);

  // 每 15 秒可见时轮询同步 + 网络恢复即同步
  useEffect(() => {
    if (!email) return;
    const tick = () => {
      if (document.visibilityState === 'visible') void runSync();
    };
    const id = window.setInterval(tick, 15_000);
    window.addEventListener('online', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('online', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [email, runSync]);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  // 路由
  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash(location.hash));
      setSidebarOpen(false);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  const navigate = useCallback((hash: string) => {
    if (location.hash === hash) setRoute(parseHash(hash));
    else location.hash = hash;
  }, []);

  // 时钟（每 60 秒刷新「今天/昨天」与相对时间）
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // 定位到指定卡片（#/note/:id）
  useEffect(() => {
    if (!route.focusId) return;
    const el = document.querySelector<HTMLElement>(`[data-note-id="${CSS.escape(route.focusId)}"]`);
    if (el) {
      el.scrollIntoView({ block: 'center' });
      el.classList.add('bg-[var(--accent-soft)]');
      window.setTimeout(() => el.classList.remove('bg-[var(--accent-soft)]'), 1600);
    }
  }, [route.focusId, version]);

  // —— 本地写操作（永远先写本地，云端在后台追）——
  const { createNote, onPin, onEdit, onDelete, onRestore, onDeleteForever, onTag } = useNoteActions({
    engine,
    store,
    refresh,
    scheduleSync,
    showToast,
    navigate,
    onCreated: () => setPlaceholderIndex((i) => i + 1),
  });

  // 快捷键
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (key === '/' || key === 'n') {
        e.preventDefault();
        if (parseHash(location.hash).view !== 'all') navigate('#/');
        setFocusTick((t) => t + 1);
      } else if (e.key === ',') {
        e.preventDefault();
        navigate('#/settings');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  // 设置回调
  const settingsCb = buildSettingsCallbacks({
    store, engine, baseUrlRef, setBaseUrl: setBaseUrlState,
    setEmail, setDevices, setProtocolTooOld, setSyncError, setLastSyncAt,
    setTheme: setThemeState, runSync, refresh, scheduleSync, showToast,
  });

  // —— 视图数据 ——
  const activeTagNode = route.tagKey !== null ? findTagNode(tagTree, route.tagKey) : null;
  const activeTagName = route.tagKey !== null ? (activeTagNode?.name ?? route.tagKey) : null;
  const shownNotes = useMemo(() => {
    if (route.view === 'tag' && route.tagKey !== null) return filterByTag(notes, route.tagKey);
    return notes.map((n) => ({ ...n }));
  }, [notes, route.tagKey, route.view]);
  const { pinned, timeline } = useMemo(() => splitPinned(shownNotes), [shownNotes]);
  const groups = useMemo(() => groupByDay(timeline, now), [timeline, now]);
  const isEmpty = notes.filter((n) => n.deletedAt === null).length === 0;


  const searchLocal = useCallback((query: string) => store.searchNotes(query), [store]);
  // 标签重命名/合并：作为普通编辑分批落本地并后台推送（可中断续传）
  const onApplyRename = useCallback(
    (plan: TagRenamePlan) => {
      try {
        for (const change of plan.changes) engine.editNote(change.id, { content: change.after });
      } catch {
        // 写入失败时保留原有卡片，横幅会提示存储空间不足
      }
      refresh();
      scheduleSync();
      navigate(`#/tags/${encodeURIComponent(tagNameKey(plan.toName))}`);
    },
    [engine, navigate, refresh, scheduleSync],
  );

  const statusText = (() => {
    if (protocolTooOld) return COPY.syncOldClient;
    if (!email) return COPY.localOnly;
    if (!online) return `${COPY.offline} · ${pending} 条待同步`;
    if (syncing) return COPY.syncSyncing;
    if (pending > 0) return `${pending} 条待同步`;
    return lastSyncAt !== null ? COPY.syncDone : '';
  })();

  const actions = { onPin, onEdit, onDelete, onTag };
  return (
    <div className="flex min-h-screen">
      <Sidebar
        nav={route.view}
        activeTag={route.view === 'tag' ? route.tagKey : null}
        stats={stats}
        tagTree={tagTree}
        heat={heat}
        open={sidebarOpen}
        onNavigate={navigate}
        onSearch={() => setSearchOpen(true)}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          statusText={statusText}
          syncError={syncError}
          showError={email !== null}
          onOpenSidebar={() => setSidebarOpen(true)}
          onHome={() => navigate('#/')}
          onSearch={() => setSearchOpen(true)}
        />

        {bootPhase === 'fallback' && <FallbackNotice />}
        {storageFull && (
          <StorageFullBanner
            onExport={() => void settingsCb.exportData()}
            onClearCache={() => {
              const cleared = store.clearImageCache();
              refresh();
              showToast(storageClearedCache(cleared));
            }}
          />
        )}

        <main className="mx-auto w-full max-w-[760px] flex-1 px-4 pb-28 md:px-8">
          {route.view === 'all' && (
            <>
              <div className="pt-4">
                <Composer
                  onSubmit={createNote}
                  placeholderIndex={placeholderIndex}
                  hint={COPY.composerHint}
                  focusTick={focusTick}
                  tags={tags}
                />
              </div>
              {isEmpty ? (
                <p className="empty-state">{COPY.emptyFirst}</p>
              ) : (
                <MemoList pinned={pinned} timeline={timeline} groups={groups} now={now} {...actions} />
              )}
            </>
          )}

          {route.view === 'tag' && route.tagKey !== null && (
            <TagView
              key={route.tagKey}
              tagKey={route.tagKey}
              tagName={activeTagName ?? route.tagKey}
              node={activeTagNode}
              allNotes={notes}
              now={now}
              onOpenTag={(key) => navigate(`#/tags/${encodeURIComponent(key)}`)}
              onBack={() => navigate('#/')}
              onApplyRename={onApplyRename}
              {...actions}
            />
          )}

          {route.view === 'review' && (
            <ReviewView notes={shownNotes} now={now} userKey={email ?? 'local'} {...actions} />
          )}
          {route.view === 'random' && <RandomView notes={shownNotes} now={now} onBack={() => navigate('#/')} {...actions} />}
          {route.view === 'stats' && <StatsView notes={notes} now={now} onTag={onTag} />}
          {route.view === 'trash' && (
            <TrashView notes={notes} now={now} onRestore={onRestore} onDeleteForever={onDeleteForever} onTag={onTag} />
          )}
          {route.view === 'settings' && (
            <SettingsView
              theme={theme}
              desktop={isDesktop}
              sync={{ baseUrl, email, syncing, lastSyncAt, pending, protocolTooOld, error: syncError, devices }}
              cb={settingsCb}
            />
          )}
        </main>
      </div>

      <SearchOverlay
        open={searchOpen}
        search={searchLocal}
        initialQuery=""
        onClose={() => setSearchOpen(false)}
        onOpenNote={(id) => navigate(`#/note/${encodeURIComponent(id)}`)}
      />

      {toast && <ToastView toast={toast} onDismiss={() => setToast(null)} />}
    </div>
  );
}
