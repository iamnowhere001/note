/** 同步生命周期 hook：引擎、Cookie 会话恢复、轮询/聚焦触发、自动备份与附件刷新编排 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SyncEngine,
  AuthError,
  ProtocolError,
  pendingCount,
  type SyncNotice,
  type SyncProgress,
  type SyncTransport,
} from '@note/sync';
import { uuidv7 } from '@note/core';
import { COPY, syncFailureNotice, syncInvalidToast, syncOfflineNotice, isAbortTimeout } from '../design/copy.ts';
import { readStored } from '../app/router.ts';
import { initialAutoSyncDelay, shouldSkipPollSync } from '../app/pacing.ts';
import { nextSyncDelay } from '../app/syncBackoff.ts';
import { installSyncRhythm } from '../app/syncRhythm.ts';
import { readNativeOnline } from '../app/nativeLifecycle.ts';
import { useBackup } from './useBackup.ts';
import { runtimePlatform } from '../app/runtime.ts';
import { fetchMe, makeTransport, type DeviceInfo } from '../api/api.ts';
import { deviceIdOf } from '../api/api.ts';
import { shouldRunWeeklyBackup } from '../domain/transfer/backup-schedule.ts';
import type { AttachmentMetaResolver } from '../domain/transfer/backup.ts';
import type { WebNoteStore } from '../store/web-store.ts';

export interface SyncHookOptions {
  store: WebNoteStore;
  refresh: () => void;
  showToast: (message: string, actionLabel?: string, action?: () => void) => void;
  /** 同步前上传本地待传附件（M2-04 注入） */
  flushAttachments?: (baseUrl: string) => Promise<unknown>;
  /** 笔记附件是否都已上传完成（M2-04 注入） */
  isAttachmentReady?: (attachmentIds: string[]) => boolean;
  /** 备份附件元数据来源（M2-04 注入） */
  attachmentMeta?: AttachmentMetaResolver;
  /** 冲突提示 Toast 的「去处理」入口（M6-06 注入） */
  openConflicts?: () => void;
}

const SYNC_ENABLED_KEY = 'note.syncEnabled';
const SESSION_EXPIRED_KEY = 'note.syncSessionExpired';

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

export function useSync(opts: SyncHookOptions) {
  const { store, refresh, showToast } = opts;
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const [baseUrl, setBaseUrl] = useState<string>(() => readStored('note.serverBase', ''));
  // M34-01：云同步默认关闭；关闭时连会话探测都不发，保证「数据只保存在这台设备」
  const [syncEnabled, setSyncEnabledState] = useState<boolean>(() => readFlag(SYNC_ENABLED_KEY));
  const [sessionChecked, setSessionChecked] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  // Android 壳优先读原生 ConnectivityManager 桥；其它平台退回 navigator.onLine
  const [online, setOnline] = useState(() => readNativeOnline() ?? navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState<SyncProgress | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(() => store.getMeta().lastSyncAt);
  const [protocolTooOld, setProtocolTooOld] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState<boolean>(() => readFlag(SESSION_EXPIRED_KEY));
  const [devices, setDevices] = useState<DeviceInfo[]>([]);

  const baseUrlRef = useRef(baseUrl);
  baseUrlRef.current = baseUrl;
  const emailRef = useRef<string | null>(email);
  emailRef.current = email;
  const onlineRef = useRef(online);
  onlineRef.current = online;
  const syncEnabledRef = useRef(syncEnabled);
  syncEnabledRef.current = syncEnabled;
  const { lastBackupAt, setLastBackupAt, backups, backupRunning, refreshBackups, backupNow, backupNowRef } = useBackup({
    store,
    showToast,
    baseUrlRef,
    emailRef,
    syncEnabledRef,
    getAttachmentMeta: () => optsRef.current.attachmentMeta,
  });

  const setSyncEnabled = useCallback((enabled: boolean) => {
    try {
      if (enabled) localStorage.setItem(SYNC_ENABLED_KEY, '1');
      else localStorage.removeItem(SYNC_ENABLED_KEY);
    } catch {
      // ignore
    }
    setSyncEnabledState(enabled);
    if (!enabled) {
      setEmail(null);
      setDevices([]);
      setSyncError(null);
      setProtocolTooOld(false);
      setSessionExpired(false);
    }
  }, []);

  useEffect(() => {
    try {
      if (sessionExpired) localStorage.setItem(SESSION_EXPIRED_KEY, '1');
      else localStorage.removeItem(SESSION_EXPIRED_KEY);
    } catch {
      // ignore
    }
  }, [sessionExpired]);

  // 登录 / 会话恢复成功（email 重新有值）即清除失效标记
  useEffect(() => {
    if (email) setSessionExpired(false);
  }, [email]);

  const baseUrlFirstRef = useRef(true);
  useEffect(() => {
    if (baseUrlFirstRef.current) {
      baseUrlFirstRef.current = false;
      return;
    }
    setSessionExpired(false);
  }, [baseUrl]);

  const noticeRef = useRef<(n: SyncNotice) => void>(() => undefined);
  noticeRef.current = (n) => {
    if (n.type === 'conflict') {
      const open = optsRef.current.openConflicts;
      showToast(COPY.conflictHint, open ? COPY.conflictOpen : undefined, open);
    } else if (n.type === 'gone') showToast(COPY.syncGoneCopy);
    else if (n.type === 'restored') showToast(COPY.trashRestoredRemote);
    else if (n.type === 'purgeUnsupported') showToast(COPY.trashPurgeUnsupported);
    else if (n.type === 'invalid') showToast(syncInvalidToast(n.reason));
  };

  const transportRef = useRef<SyncTransport | null>(null);
  if (!transportRef.current) transportRef.current = makeTransport(() => baseUrlRef.current);
  const engineRef = useRef<SyncEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new SyncEngine({
      store,
      docsStore: store,
      transport: transportRef.current,
      deviceId: deviceIdOf(),
      newId: () => uuidv7(),
      onNotice: (n) => noticeRef.current(n),
      onProgress: (p) => setSyncProgress(p),
      // 附件缺失回执（ADR-0037）：先跑一遍待传附件，再用登记表复核是否真的补齐
      onMissingAttachments: async (ids) => {
        const flush = optsRef.current.flushAttachments;
        if (!flush) return false;
        try {
          await flush(baseUrlRef.current);
        } catch {
          return false;
        }
        return optsRef.current.isAttachmentReady?.(ids) ?? true;
      },
    });
  }
  const engine = engineRef.current;

  const syncingRef = useRef(false);
  const failuresRef = useRef(0);
  const pollTimerRef = useRef<number | null>(null);
  const armPollRef = useRef<() => void>(() => undefined);
  const autoSyncRef = useRef<(reset: boolean) => Promise<void>>(async () => undefined);

  const clearPoll = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const attemptSync = useCallback(
    async (reset: boolean) => {
      if (reset) failuresRef.current = 0;
      if (!syncEnabledRef.current || !emailRef.current) {
        clearPoll();
        return;
      }
      if (syncingRef.current) return;
      if (!onlineRef.current) {
        // 离线：不空转发请求；本机改动保留，联网事件会立即触发同步
        failuresRef.current += 1;
        setSyncError(syncOfflineNotice(pendingCount(store, store)));
        clearPoll();
        return;
      }
      syncingRef.current = true;
      setSyncing(true);
      setSyncError(null);
      setSyncProgress({ pushed: 0, remaining: pendingCount(store, store) });
      let failed = false;
      try {
        const flush = optsRef.current.flushAttachments;
        if (flush) await flush(baseUrlRef.current).catch(() => undefined);
        const summary = await engine.syncOnce();
        if (summary.needsRetry) {
          failed = true;
          // ADR-0047 / M196-01：中断不写成「刚刚同步」，给出类别原因与待同步条数
          setSyncError(syncFailureNotice(summary.interrupted, pendingCount(store, store)));
        } else {
          setLastSyncAt(Date.now());
          setProtocolTooOld(false);
        }
        // 空闲轮询常见零变更：只有确实推上去 / 拉下来 / 产生冲突才触发整页派生重算
        if (summary.pushed > 0 || summary.pulled > 0 || summary.conflicts > 0 || summary.reset) refresh();
        const meta = store.getMeta();
        const hasData = meta.cursor > 0 || (store.hasNotes?.() ?? store.listNotes().length > 0);
        if (!summary.needsRetry && hasData && shouldRunWeeklyBackup(meta, Date.now())) void backupNowRef.current(true);
      } catch (err) {
        failed = true;
        if (err instanceof AuthError) {
          // 登录失效：清掉会话但显式保留失效标记，让状态文案 / 顶栏 / 登录区都能说明下一步
          setEmail(null);
          setSessionExpired(true);
          setSyncError(COPY.syncAuthExpired);
        } else if (err instanceof ProtocolError) {
          setProtocolTooOld(true);
          setSyncError(COPY.syncOldClient);
        } else {
          setSyncError(syncFailureNotice(isAbortTimeout(err) ? 'timeout' : 'network', pendingCount(store, store)));
        }
        refresh();
      } finally {
        syncingRef.current = false;
        setSyncing(false);
        setSyncProgress(null);
        failuresRef.current = failed ? failuresRef.current + 1 : 0;
        // 无论成功失败都重新排程：请求超时后 syncing 复位，手动重试与自动退避都继续可用
        armPollRef.current();
      }
    },
    [clearPoll, engine, refresh, store],
  );
  autoSyncRef.current = attemptSync;

  /** 手动同步：重置退避后立即尝试（侧栏 / 设置 / 下拉 / 错误横幅重试共用） */
  const runSync = useCallback(async () => {
    await attemptSync(true);
  }, [attemptSync]);

  const armPoll = useCallback(() => {
    clearPoll();
    if (!syncEnabledRef.current || !emailRef.current || !onlineRef.current) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    const delay = nextSyncDelay(failuresRef.current);
    pollTimerRef.current = window.setTimeout(() => {
      pollTimerRef.current = null;
      // Android 轮询落在用户输入中时让到下一轮，避免远程拉取 + 全页派生打断书写（M186-01）
      const active = document.activeElement as HTMLElement | null;
      if (active && shouldSkipPollSync(runtimePlatform(), active.tagName ?? '', Boolean(active.isContentEditable))) {
        armPollRef.current();
        return;
      }
      void autoSyncRef.current(false);
    }, delay);
  }, [clearPoll]);
  armPollRef.current = armPoll;

  const scheduleTimer = useRef<number | null>(null);
  const scheduleSync = useCallback(() => {
    if (!syncEnabledRef.current || !emailRef.current) return;
    if (scheduleTimer.current !== null) window.clearTimeout(scheduleTimer.current);
    // 用户刚写完卡片：视为手动触发，重置退避尽快推送
    scheduleTimer.current = window.setTimeout(() => void attemptSync(true), 450);
  }, [attemptSync]);

  // 启动/开启同步：恢复会话（Web 凭 Cookie；桌面端凭该服务器 origin 的 Bearer token，没有 token 时不发网络请求）
  useEffect(() => {
    if (!syncEnabled) {
      setEmail(null);
      setSessionChecked(true);
      return;
    }
    let cancelled = false;
    setSessionChecked(false);
    fetchMe(baseUrlRef.current)
      .then((me) => {
        if (cancelled) return;
        if (me) {
          setEmail(me.email);
          setLastSyncAt(store.getMeta().lastSyncAt);
          setLastBackupAt(store.getMeta().lastBackupAt);
        } else {
          setEmail(null);
        }
        setSessionChecked(true);
      })
      // 服务端不可达时保持未登录态即可，不能留下未处理的 Promise 拒绝
      .catch(() => {
        if (!cancelled) setSessionChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [syncEnabled, store]);

  /** 手动重新检测会话（设置页「重新检测」/配对后刷新登录态） */
  const refreshSession = useCallback(async (): Promise<string | null> => {
    if (!syncEnabledRef.current) return null;
    const me = await fetchMe(baseUrlRef.current).catch(() => null);
    if (me) {
      setEmail(me.email);
      setLastSyncAt(store.getMeta().lastSyncAt);
      setLastBackupAt(store.getMeta().lastBackupAt);
      return me.email;
    }
    setEmail(null);
    return null;
  }, [store]);

  // 首轮自动同步：Android 壳先让首屏卡片落地，再延迟拉取；Web / 桌面保持立即（M186-01）
  const initialSyncScheduledRef = useRef(false);
  useEffect(() => {
    if (!email) {
      initialSyncScheduledRef.current = false;
      failuresRef.current = 0;
      clearPoll();
      return;
    }
    const delay = initialSyncScheduledRef.current ? 0 : initialAutoSyncDelay(runtimePlatform());
    initialSyncScheduledRef.current = true;
    if (delay <= 0) {
      void attemptSync(true);
      return;
    }
    const id = window.setTimeout(() => void attemptSync(true), delay);
    return () => window.clearTimeout(id);
  }, [email, attemptSync, clearPoll]);

  // 自动同步节奏（M196-01）：前台恢复 / 网络恢复立即同步；同步结束后由 attemptSync 再排下一轮
  useEffect(() => {
    const syncIfLoggedIn = () => {
      if (emailRef.current) void autoSyncRef.current(true);
    };
    const stop = installSyncRhythm({
      onForeground: syncIfLoggedIn,
      onNetwork: (next) => {
        onlineRef.current = next;
        setOnline(next);
        if (next) syncIfLoggedIn();
        else if (emailRef.current) {
          setSyncError(syncOfflineNotice(pendingCount(store, store)));
          clearPoll();
        }
      },
      onInitialOnline: (next) => {
        onlineRef.current = next;
        setOnline(next);
      },
    });
    return () => {
      clearPoll();
      stop();
    };
  }, [clearPoll, store]);

  return {
    engine,
    baseUrl,
    setBaseUrl,
    syncEnabled,
    setSyncEnabled,
    sessionChecked,
    refreshSession,
    email,
    setEmail,
    online,
    syncing,
    progress: syncProgress,
    lastSyncAt,
    sessionExpired,
    setLastSyncAt,
    protocolTooOld,
    setProtocolTooOld,
    syncError,
    setSyncError,
    devices,
    setDevices,
    lastBackupAt,
    backups,
    backupRunning,
    refreshBackups,
    backupNow: () => void backupNow(false),
    runSync,
    scheduleSync,
  };
}
