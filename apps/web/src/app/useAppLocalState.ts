import { useCallback, useEffect, useRef, useState } from 'react';
import type { ToastState } from '../components/ui/Toast.tsx';
import { useFontPrefs } from '../hooks/useFontPrefs.ts';
import { useTheme } from '../hooks/useTheme.ts';
import { useFreshNote } from '../hooks/useFreshNote.ts';
import { useDesktopLinks } from '../hooks/useDesktopLinks.ts';
import { useDesktopUpdateStartup } from '../hooks/useDesktopUpdate.ts';
import { useReviewReminder } from '../hooks/useReviewReminder.ts';
import { useNativeIntents } from '../hooks/useNativeIntents.ts';
import { useAndroidReviewSchedule } from '../hooks/useAndroidReviewSchedule.ts';
import { useAndroidUpdateStartup } from '../hooks/useAndroidUpdate.ts';
import { subscribeHistoryDialog } from '../domain/notes/historyOpen.ts';
import { startReviewTraySync } from './reviewStatusBridge.ts';
import type { SettingsPlatform } from '../design/platformCopy.ts';
import { dateHash, parseHash, type NavKey, type Route } from './router.ts';
import { isViewLoaded, preloadView } from './lazyViews.ts';
import { viewIdForRoute } from './routeView.ts';
import { scrollPageTop } from './scroll.ts';
import { useHashRoute } from './useHashRoute.ts';
import { useViewPrefetch } from './useViewPrefetch.ts';
import { isMacDesktop } from './desktop.ts';
import { runtimePlatform } from './runtime.ts';
import { syncSystemBars, watchSystemBars } from './systemBars.ts';
import { useBackHandler } from './useBackHandler.ts';
import { BACK_PRIORITY } from './backStack.ts';
import type { WebNoteStore } from '../store/web-store.ts';
import type { BootPhase } from './bootstrap.ts';

interface Options {
  store: WebNoteStore;
  bootPhase: BootPhase;
  shareText?: string;
}

/** 组合根的本地外壳状态：路由记忆、深浅主题与字体、Toast、抽屉、版本历史弹窗与桌面端壳钩子 */
export function useAppLocalState({ store, bootPhase, shareText }: Options) {
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const [now, setNow] = useState(() => Date.now());
  const [searchOpen, setSearchOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [route, setRoute] = useHashRoute(() => setSidebarOpen(false));
  // 冷分块导航的乐观高亮：目标入口先亮起，路由提交（分块就绪）后清掉（M184-01）
  const [pendingNav, setPendingNav] = useState<NavKey | null>(null);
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
  // 设置页按运行环境区分展示：Tauri 壳为客户端（macOS 单独标明），浏览器为网页版
  const runtime = runtimePlatform();
  // 预取策略按运行平台而非「是否有本地库」：Android 壳虽走本地 IPC，也不能按桌面全量预取（M186-01）
  const desktopShell = runtime === 'macos' || runtime === 'windows' || runtime === 'other';
  useViewPrefetch(bootPhase === 'ready', { desktop: desktopShell, android: runtime === 'android' });
  const platform: SettingsPlatform =
    runtime === 'web' ? 'web' : runtime === 'macos' ? 'macos' : runtime === 'android' ? 'android' : 'desktop';
  useEffect(() => store.subscribeStorage(setStorageFull), [store]);
  useEffect(() => subscribeHistoryDialog(setHistoryNoteId), []);
  // 菜单栏「今日是否已回顾」小标记（M7-05）：桌面端把本地记录同步到托盘；Web 端无托盘不做事
  useEffect(() => startReviewTraySync(), []);
  const [theme, setThemeState] = useTheme();
  // Android 壳：状态栏 / 导航栏图标亮暗跟随主题（M185-04）
  useEffect(() => {
    syncSystemBars();
  }, [theme]);
  useEffect(() => watchSystemBars(), []);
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
      return;
    }
    const next = parseHash(hash);
    const viewId = viewIdForRoute(next);
    if (viewId !== null && !isViewLoaded(viewId)) {
      // 目标分块还没就绪（键盘快捷键 / 程序化导航 / 未悬停直接点）：立刻开取并先高亮入口
      setPendingNav(next.view);
      void preloadView(viewId);
    } else {
      setPendingNav(null);
    }
    location.hash = hash;
  }, []);
  // 路由对象每次提交都换新引用：任何一次路由提交后都清掉等待中的乐观高亮
  useEffect(() => {
    setPendingNav(null);
  }, [route]);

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
  // Android 返回键分级栈最低层：非首页子路由回到首页（M185-04）
  useBackHandler('route', BACK_PRIORITY.route, base.view !== 'all', () => navigate('#/'));
  useDesktopLinks(navigate);
  useDesktopUpdateStartup();
  // Android 原生入口（分享 / 快捷方式 / 通知点按）、回顾提醒闹钟同步与 GitHub 更新检查（M185-05；均有 androidShell 门控）
  useNativeIntents({ navigate, setPrefill: setSharePrefill });
  useAndroidReviewSchedule();
  useAndroidUpdateStartup();
  const macDesktop = isMacDesktop();

  useReviewReminder({ navigate, showToast });

  // 时钟（每 60 秒刷新「今天/昨天」与相对时间）
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const onSelectDate = useCallback(
    (date: string | null) => navigate(date === null ? '#/' : dateHash(date)),
    [navigate],
  );

  return {
    version,
    refresh,
    now,
    searchOpen,
    setSearchOpen,
    sidebarOpen,
    setSidebarOpen,
    route,
    nav: pendingNav ?? route.view,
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
    platform,
    theme,
    setThemeState,
    font,
    setFont,
    navigate,
    settingsOpen,
    base,
    closeSettings,
    macDesktop,
    onSelectDate,
  };
}
