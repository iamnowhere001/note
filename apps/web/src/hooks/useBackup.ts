/** 云端备份状态（从 useSync 拆出）：读取备份列表、手动/静默生成逻辑备份 */
import { useCallback, useRef, useState, type RefObject } from 'react';
import { COPY } from '../design/copy.ts';
import { fetchBackups, type BackupInfo } from '../api/api.ts';
import type { AttachmentMetaResolver } from '../domain/transfer/backup.ts';
import { runLogicalBackup } from '../store/backupRunner.ts';
import type { WebNoteStore } from '../store/web-store.ts';

export interface BackupHookOptions {
  store: WebNoteStore;
  showToast: (message: string) => void;
  baseUrlRef: RefObject<string>;
  emailRef: RefObject<string | null>;
  syncEnabledRef: RefObject<boolean>;
  /** 每次备份时取最新的附件元数据来源（由 useSync 注入） */
  getAttachmentMeta: () => AttachmentMetaResolver | undefined;
}

export function useBackup({
  store,
  showToast,
  baseUrlRef,
  emailRef,
  syncEnabledRef,
  getAttachmentMeta,
}: BackupHookOptions) {
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(() => store.getMeta().lastBackupAt);
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [backupRunning, setBackupRunning] = useState(false);
  const runningRef = useRef(false);

  const refreshBackups = useCallback(() => {
    if (!syncEnabledRef.current || !navigator.onLine || !emailRef.current) return;
    void fetchBackups(baseUrlRef.current)
      .then(setBackups)
      .catch(() => setBackups([]));
  }, [baseUrlRef, emailRef, syncEnabledRef]);

  const backupNow = useCallback(
    async (silent = false) => {
      if (!syncEnabledRef.current || !emailRef.current || !navigator.onLine || runningRef.current) return;
      runningRef.current = true;
      setBackupRunning(true);
      try {
        const attachmentMeta = getAttachmentMeta();
        const res = await runLogicalBackup(baseUrlRef.current, store, attachmentMeta ? { attachmentMeta } : {});
        if (res.ok) {
          setLastBackupAt(store.getMeta().lastBackupAt);
          refreshBackups();
        } else if (!silent) {
          showToast(res.message ?? COPY.backupFailed);
        }
      } catch {
        if (!silent) showToast(COPY.backupFailed);
      } finally {
        runningRef.current = false;
        setBackupRunning(false);
      }
    },
    [baseUrlRef, emailRef, getAttachmentMeta, refreshBackups, showToast, store, syncEnabledRef],
  );
  const backupNowRef = useRef(backupNow);
  backupNowRef.current = backupNow;

  return { lastBackupAt, setLastBackupAt, backups, backupRunning, refreshBackups, backupNow, backupNowRef };
}
