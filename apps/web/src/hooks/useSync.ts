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
import { COPY, syncInterruptedCopy, syncInvalidToast } from '../design/copy.ts';
import { readStored } from '../app/router.ts';
import { initialAutoSyncDelay, shouldSkipPollSync } from '../app/pacing.ts';
import { runtimePlatform } from '../app/runtime.ts';
import { fetchBackups, fetchMe, makeTransport, type BackupInfo, type DeviceInfo } from '../api/api.ts';
import { deviceIdOf } from '../api/api.ts';
import { shouldRunWeeklyBackup } from '../domain/transfer/backup-schedule.ts';
import type { AttachmentMetaResolver } from '../domain/transfer/backup.ts';
import { runLogicalBackup } from '../store/backupRunner.ts';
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

function readSyncEnabled(): boolean {
  try {
    return localStorage.getItem(SYNC_ENABLED_KEY) === '1';
  } catch {
    return false;
  }
}

function readSessionExpired(): boolean {
  try {
    return localStorage.getItem(SESSION_EXPIRED_KEY) === '1';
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
  const [syncEnabled, setSyncEnabledState] = useState<boolean>(readSyncEnabled);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState<SyncProgress | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(() => store.getMeta().lastSyncAt);
  const [protocolTooOld, setProtocolTooOld] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState<boolean>(readSessionExpired);
  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(() => store.getMeta().lastBackupAt);
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [backupRunning, setBackupRunning] = useState(false);

  const baseUrlRef = useRef(baseUrl);
  baseUrlRef.current = baseUrl;
  const emailRef = useRef<string | null>(email);
  emailRef.current = email;
  const syncEnabledRef = useRef(syncEnabled);
  syncEnabledRef.current = syncEnabled;
  const backupRunningRef = useRef(false);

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

  const refreshBackups = useCallback(() => {
    if (!syncEnabledRef.current || !navigator.onLine || !emailRef.current) return;
    void fetchBackups(baseUrlRef.current)
      .then(setBackups)
      .catch(() => setBackups([]));
  }, []);

  const backupNow = useCallback(
    async (silent = false) => {
      if (!syncEnabledRef.current || !emailRef.current || !navigator.onLine || backupRunningRef.current) return;
      backupRunningRef.current = true;
      setBackupRunning(true);
      try {
        const res = await runLogicalBackup(baseUrlRef.current, store, {
          ...(optsRef.current.attachmentMeta ? { attachmentMeta: optsRef.current.attachmentMeta } : {}),
        });
        if (res.ok) {
          setLastBackupAt(store.getMeta().lastBackupAt);
          refreshBackups();
        } else if (!silent) {
          showToast(res.message ?? COPY.backupFailed);
        }
      } catch {
        if (!silent) showToast(COPY.backupFailed);
      } finally {
        backupRunningRef.current = false;
        setBackupRunning(false);
      }
    },
    [refreshBackups, showToast, store],
  );
  const backupNowRef = useRef(backupNow);
  backupNowRef.current = backupNow;

  const syncingRef = useRef(false);
  const runSync = useCallback(async () => {
    if (!syncEnabledRef.current || syncingRef.current || !emailRef.current || !navigator.onLine) return;
    syncingRef.current = true;
    setSyncing(true);
    setSyncError(null);
    setSyncProgress({ pushed: 0, remaining: pendingCount(store, store) });
    try {
      const flush = optsRef.current.flushAttachments;
      if (flush) await flush(baseUrlRef.current).catch(() => undefined);
      const summary = await engine.syncOnce();
      if (summary.needsRetry) {
        // ADR-0047：中断/失败不写成「刚刚同步」，给出明确原因，待同步保留到下一轮
        setSyncError(syncInterruptedCopy(summary.interrupted));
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
      if (err instanceof AuthError) {
        // 登录失效：清掉会话但显式保留失效标记，让状态文案 / 顶栏 / 登录区都能说明下一步
        setEmail(null);
        setSessionExpired(true);
        setSyncError(COPY.syncAuthExpired);
      } else if (err instanceof ProtocolError) {
        setProtocolTooOld(true);
        setSyncError(COPY.syncOldClient);
      } else {
        setSyncError(COPY.syncNetworkRetry);
      }
      refresh();
    } finally {
      syncingRef.current = false;
      setSyncing(false);
      setSyncProgress(null);
    }
  }, [engine, refresh, store]);

  const scheduleTimer = useRef<number | null>(null);
  const scheduleSync = useCallback(() => {
    if (!syncEnabledRef.current || !emailRef.current) return;
    if (scheduleTimer.current !== null) window.clearTimeout(scheduleTimer.current);
    scheduleTimer.current = window.setTimeout(() => void runSync(), 450);
  }, [runSync]);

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
      return;
    }
    const delay = initialSyncScheduledRef.current ? 0 : initialAutoSyncDelay(runtimePlatform());
    initialSyncScheduledRef.current = true;
    if (delay <= 0) {
      void runSync();
      return;
    }
    const id = window.setTimeout(() => void runSync(), delay);
    return () => window.clearTimeout(id);
  }, [email, runSync]);

  useEffect(() => {
    if (!email) return;
    const tick = () => {
      if (document.visibilityState === 'visible') void runSync();
    };
    // Android 15s 轮询落在用户输入中时让到下一轮，避免远程拉取 + 全页派生打断书写（M186-01）
    const poll = () => {
      if (document.visibilityState !== 'visible') return;
      const active = document.activeElement as HTMLElement | null;
      if (active && shouldSkipPollSync(runtimePlatform(), active.tagName ?? '', Boolean(active.isContentEditable)))
        return;
      void runSync();
    };
    const id = window.setInterval(poll, 15_000);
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
