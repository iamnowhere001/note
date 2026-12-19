import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SyncEngine, AuthError, ProtocolError, type SyncNotice, type SyncTransport } from '@note/sync';
import { uuidv7 } from '@note/core';
import { COPY } from './copy.ts';
import { Sidebar } from './components/Sidebar.tsx';
import { TopBar } from './components/TopBar.tsx';
import { Composer } from './components/Composer.tsx';
import { MemoList } from './components/MemoList.tsx';
import { SearchOverlay } from './components/SearchOverlay.tsx';
import { ReviewView } from './views/ReviewView.tsx';
import { RandomView } from './views/RandomView.tsx';
import { StatsView } from './views/StatsView.tsx';
import { TrashView } from './views/TrashView.tsx';
import { SettingsView } from './views/SettingsView.tsx';
import { parseHash, readStored, type Route } from './router.ts';
import { useTheme } from './useTheme.ts';
import { buildSettingsCallbacks } from './settingsActions.ts';
import { useNoteActions } from './useNoteActions.ts';
import { LocalStorageNoteStore } from './store.ts';
import { deviceIdOf, fetchMe, makeTransport, type DeviceInfo } from './api.ts';
import {
  computeStats,
  filterByTag,
  groupByDay,
  heatmap,
  splitPinned,
  tagCounts,
} from './view.ts';

interface Toast {
  message: string;
  actionLabel?: string;
  action?: () => void;
}

export default function App() {
  const storeRef = useRef<LocalStorageNoteStore | null>(null);
  if (!storeRef.current) storeRef.current = new LocalStorageNoteStore();
  const store = storeRef.current;

  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));
  const [now, setNow] = useState(() => Date.now());
  const [searchOpen, setSearchOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [focusTick, setFocusTick] = useState(0);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<number | null>(null);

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
  const stats = useMemo(() => computeStats(notes), [notes]);
  const heat = useMemo(() => heatmap(notes, now, 365), [notes, now]);
  const pending = notes.filter((n) => n.dirty).length + (store.getSetting()?.dirty ? 1 : 0);

  // —— 同步 ——
  const syncingRef = useRef(false);
  const runSync = useCallback(async () => {
    if (syncingRef.current || !emailRef.current || !navigator.onLine) return;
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
  }, [engine, refresh]);

  const scheduleTimer = useRef<number | null>(null);
  const scheduleSync = useCallback(() => {
    if (!emailRef.current) return;
    if (scheduleTimer.current !== null) window.clearTimeout(scheduleTimer.current);
    scheduleTimer.current = window.setTimeout(() => void runSync(), 450);
  }, [runSync]);

  // 启动：恢复会话（Cookie）
  useEffect(() => {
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
  }, [store]);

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
    store,
    baseUrlRef,
    setBaseUrl: setBaseUrlState,
    setEmail,
    setDevices,
    setProtocolTooOld,
    setSyncError,
    setLastSyncAt,
    setTheme: setThemeState,
    runSync,
    refresh,
    scheduleSync,
    showToast,
  });

  // —— 视图数据 ——
  const activeTagName = route.tagKey !== null ? (tags.find((t) => t.key === route.tagKey)?.name ?? route.tagKey) : null;
  const shownNotes = useMemo(() => {
    if (route.view === 'tag' && route.tagKey !== null) return filterByTag(notes, route.tagKey);
    return notes.map((n) => ({ ...n }));
  }, [notes, route.tagKey, route.view]);
  const { pinned, timeline } = useMemo(() => splitPinned(shownNotes), [shownNotes]);
  const groups = useMemo(() => groupByDay(timeline, now), [timeline, now]);
  const isEmpty = notes.filter((n) => n.deletedAt === null).length === 0;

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
        tags={tags}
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

        <main className="mx-auto w-full max-w-[760px] flex-1 px-4 pb-28 md:px-8">
          {route.view === 'all' && (
            <>
              <div className="pt-2">
                <Composer
                  onSubmit={createNote}
                  placeholderIndex={placeholderIndex}
                  hint={COPY.composerHint}
                  focusTick={focusTick}
                />
              </div>
              {isEmpty ? (
                <p className="py-12 text-center text-[15px] text-[var(--ink-muted)]">{COPY.emptyFirst}</p>
              ) : (
                <MemoList pinned={pinned} timeline={timeline} groups={groups} now={now} {...actions} />
              )}
            </>
          )}

          {route.view === 'tag' && (
            <>
              <div className="flex items-baseline justify-between gap-3 pt-6 pb-1">
                <h1 className="truncate text-[20px] font-semibold text-[var(--ink)]">
                  <span className="text-[var(--accent)]">#</span>
                  {activeTagName}
                </h1>
                <button type="button" onClick={() => navigate('#/')} className="shrink-0 text-[13px] text-[var(--ink-muted)] hover:text-[var(--ink)]">
                  {COPY.back}时间线
                </button>
              </div>
              <p className="tabular pb-1 text-[13px] text-[var(--ink-muted)]">{shownNotes.length} 张卡片（不含子标签）</p>
              {shownNotes.length === 0 ? (
                <p className="py-10 text-[15px] text-[var(--ink-muted)]">这个标签下暂时没有卡片。</p>
              ) : (
                <MemoList pinned={pinned} timeline={timeline} groups={groups} now={now} {...actions} />
              )}
            </>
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
              sync={{ baseUrl, email, syncing, lastSyncAt, pending, protocolTooOld, error: syncError, devices }}
              cb={settingsCb}
            />
          )}
        </main>
      </div>

      <SearchOverlay
        open={searchOpen}
        notes={notes}
        initialQuery=""
        onClose={() => setSearchOpen(false)}
        onOpenNote={(id) => navigate(`#/note/${encodeURIComponent(id)}`)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="toast-in fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-[12px] border border-[var(--line-strong)] bg-[var(--surface)] px-4 py-2 text-[13px] text-[var(--ink)] shadow-[var(--shadow-overlay)]"
        >
          <span className="max-w-[420px]">{toast.message}</span>
          {toast.actionLabel && toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action?.();
                setToast(null);
              }}
              className="shrink-0 font-medium text-[var(--accent)] hover:underline"
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
