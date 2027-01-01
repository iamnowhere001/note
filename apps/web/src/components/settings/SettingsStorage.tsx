/** 设置 · 缓存：本机存储占用、持久存储保护、图片缓存与本地数据清空 */
import { useRef, useState } from 'react';
import { COPY } from '../../design/copy.ts';
import { PLATFORM_COPY, isWebPlatform, type SettingsPlatform } from '../../design/platformCopy.ts';
import {
  dataClearedLabel,
  dataExportedFile,
  formatStorageBytes,
  imageCacheClearedLabel,
  imageCacheDesc,
  storageCardChip,
  storageImageChip,
  storagePercentLabel,
  storageQuotaLabel,
  storageTrashChip,
  storageUsedLabel,
  storageUsedPercent,
} from '../../design/settingsCopy.ts';
import { requestPersistence } from '../../domain/transfer/storage-facts.ts';
import { useStorageFacts } from '../../hooks/useStorageFacts.ts';
import type { DataSummary, SettingsCallbacks } from '../../types.ts';
import { IconSync } from '../icons/Icon.tsx';
import { SettingsGroup, SettingsRow } from './SettingsPrimitives.tsx';

interface Props {
  cb: SettingsCallbacks;
  summary: DataSummary;
  /** 已连接云端账号：清空本地数据后可重新拉取；否则是唯一的本地副本，需要更强的确认提示 */
  cloud: boolean;
  /** 缓存页存储说明按运行环境区分（网页版写浏览器，客户端写本机数据库） */
  platform: SettingsPlatform;
}

export function SettingsStorage({ cb, summary, cloud, platform }: Props) {
  const [tick, setTick] = useState(0);
  const facts = useStorageFacts(tick);
  const reload = () => setTick((n) => n + 1);
  const clearTriggerRef = useRef<HTMLButtonElement>(null);
  const focusTrigger = () => window.setTimeout(() => clearTriggerRef.current?.focus(), 0);

  const [clearingCache, setClearingCache] = useState(false);
  const [cacheNote, setCacheNote] = useState<string | null>(null);
  const [cacheError, setCacheError] = useState<string | null>(null);
  const [persistBusy, setPersistBusy] = useState(false);
  const [persistNote, setPersistNote] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearingLocal, setClearingLocal] = useState(false);
  const [localNote, setLocalNote] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [backingUp, setBackingUp] = useState(false);
  const [backupNote, setBackupNote] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);

  const web = isWebPlatform(platform);
  const android = platform === 'android';
  const percent = storageUsedPercent(facts.usage, facts.quota);
  const usageKnown = facts.usage !== null;
  const quotaKnown = facts.quota !== null && facts.quota > 0;
  const usedBytes = facts.usage ?? 0;
  const fillWidth = usedBytes > 0 ? Math.max(percent, 2) : 0;

  const clearImageCache = async () => {
    if (clearingCache) return;
    setClearingCache(true);
    setCacheError(null);
    setCacheNote(null);
    try {
      const cleared = await cb.clearImageCache();
      setCacheNote(imageCacheClearedLabel(cleared));
      reload();
    } catch {
      setCacheError(COPY.storageCacheFailed);
    } finally {
      setClearingCache(false);
    }
  };

  const askPersistence = async () => {
    if (persistBusy) return;
    setPersistBusy(true);
    setPersistNote(null);
    try {
      const granted = await requestPersistence();
      setPersistNote(granted ? COPY.storagePersistGranted : COPY.storagePersistDenied);
      reload();
    } finally {
      setPersistBusy(false);
    }
  };

  const openConfirm = () => {
    setLocalNote(null);
    setLocalError(null);
    setBackupNote(null);
    setBackupError(null);
    setConfirmClear(true);
  };

  const cancelClear = () => {
    if (clearingLocal || backingUp) return;
    setConfirmClear(false);
    setBackupNote(null);
    setBackupError(null);
    focusTrigger();
  };

  const backupFirst = async () => {
    if (backingUp) return;
    setBackingUp(true);
    setBackupError(null);
    setBackupNote(null);
    try {
      const res = await cb.exportData();
      if (res.ok) setBackupNote(dataExportedFile(res.filename));
      else setBackupError(res.message || COPY.dataExportFailed);
    } catch {
      setBackupError(COPY.dataExportFailed);
    } finally {
      setBackingUp(false);
    }
  };

  const clearLocal = () => {
    if (clearingLocal) return;
    setClearingLocal(true);
    setLocalError(null);
    try {
      const cleared = cb.clearLocal();
      setConfirmClear(false);
      setLocalNote(dataClearedLabel(cleared));
      setBackupNote(null);
      setBackupError(null);
      setCacheNote(null);
      setCacheError(null);
      reload();
      focusTrigger();
    } catch {
      setLocalError(COPY.settingsActionFailed);
    } finally {
      setClearingLocal(false);
    }
  };

  return (
    <>
      <SettingsGroup label={COPY.dataStorageGroup}>
        <div className="settings-storage-overview">
          <div className="settings-storage-head">
            <div className="min-w-0">
              <div className="settings-storage-title">{COPY.storageUsageLabel}</div>
              <div className="settings-storage-used tabular" aria-live="polite">
                {usageKnown
                  ? storageUsedLabel(formatStorageBytes(usedBytes))
                  : web
                    ? COPY.storageUsageUnknown
                    : android
                      ? PLATFORM_COPY.storageUsageUnknownAndroid
                      : PLATFORM_COPY.storageUsageUnknownDesktop}
              </div>
              {quotaKnown && (
                <div className="settings-storage-sub tabular">
                  {storageQuotaLabel(formatStorageBytes(facts.quota ?? 0))}
                </div>
              )}
            </div>
            {usageKnown && quotaKnown && (
              <span className="pill tabular">{storagePercentLabel(percent, usedBytes)}</span>
            )}
          </div>
          {usageKnown && quotaKnown && (
            <div
              className="settings-storage-meter"
              role="progressbar"
              aria-label={COPY.storageMeterLabel}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
            >
              <span className="settings-storage-meter-fill" style={{ width: `${fillWidth}%` }} />
            </div>
          )}
          <div className="settings-storage-chips">
            <span className="settings-pack-chip tabular">{storageCardChip(summary.notes)}</span>
            {summary.trashed > 0 && (
              <span className="settings-pack-chip tabular">{storageTrashChip(summary.trashed)}</span>
            )}
            <span className="settings-pack-chip tabular">
              {storageImageChip(facts.imageCount, formatStorageBytes(facts.imageBytes ?? 0))}
            </span>
          </div>
          <p className="settings-footnote settings-storage-tip">
            {web
              ? COPY.storageUsageHint
              : android
                ? PLATFORM_COPY.storageUsageHintAndroid
                : PLATFORM_COPY.storageUsageHintDesktop}
          </p>
        </div>

        {facts.persistSupported && (
          <SettingsRow
            title={COPY.storagePersistTitle}
            desc={facts.persisted ? COPY.storagePersistDescOn : COPY.storagePersistDescOff}
          >
            {facts.persisted ? (
              <span className="pill">{COPY.storagePersistBadgeOn}</span>
            ) : (
              <button
                type="button"
                className="btn btn-line btn-sm"
                disabled={persistBusy || facts.persisted === null}
                onClick={() => void askPersistence()}
              >
                {persistBusy && <IconSync size={14} className="sync-spin" />}
                {persistBusy ? COPY.storagePersistRequesting : COPY.storagePersistAction}
              </button>
            )}
          </SettingsRow>
        )}
        {persistNote && (
          <div className="settings-form-foot">
            <p className="settings-form-note" role="status">
              {persistNote}
            </p>
          </div>
        )}

        <SettingsRow
          title={COPY.dataImageCacheTitle}
          desc={
            facts.imageCount === null
              ? COPY.storageCacheLoading
              : imageCacheDesc(facts.imageCount, formatStorageBytes(facts.imageBytes ?? 0))
          }
        >
          <button
            type="button"
            className="btn btn-line btn-sm"
            disabled={clearingCache}
            onClick={() => void clearImageCache()}
          >
            {clearingCache && <IconSync size={14} className="sync-spin" />}
            {clearingCache ? COPY.storageCacheClearing : COPY.storageClearCache}
          </button>
        </SettingsRow>
        {(cacheNote || cacheError) && (
          <div className="settings-form-foot">
            {cacheNote && (
              <p className="settings-form-note" role="status">
                {cacheNote}
              </p>
            )}
            {cacheError && (
              <p className="settings-form-error" role="alert">
                {cacheError}
              </p>
            )}
          </div>
        )}
      </SettingsGroup>

      <SettingsGroup label={COPY.dataDangerGroup} footnote={cloud ? COPY.dataDangerFootnoteCloud : undefined}>
        <SettingsRow
          danger
          stack={confirmClear}
          title={COPY.dataLocalTitle}
          desc={cloud ? COPY.dataClearLocalDesc : COPY.dataClearLocalDescLocal}
          onKeyDown={(e) => {
            if (!confirmClear || e.key !== 'Escape') return;
            e.stopPropagation();
            cancelClear();
          }}
        >
          {confirmClear ? (
            <div className="settings-revoke">
              <span className="settings-revoke-text" role="status">
                {cloud ? COPY.dataClearConfirmCloud : COPY.dataClearConfirmLocal}
              </span>
              <div className="settings-deploy-actions">
                {!cloud && (
                  <button
                    type="button"
                    className="btn btn-line btn-sm"
                    disabled={backingUp || clearingLocal}
                    onClick={() => void backupFirst()}
                  >
                    {backingUp && <IconSync size={14} className="sync-spin" />}
                    {backingUp ? COPY.dataExporting : COPY.dataClearBackupFirst}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={clearingLocal || backingUp}
                  onClick={clearLocal}
                >
                  {clearingLocal && <IconSync size={14} className="sync-spin" />}
                  {clearingLocal ? COPY.dataClearing : COPY.dataClearConfirmButton}
                </button>
                <button
                  type="button"
                  className="btn btn-text btn-sm"
                  disabled={clearingLocal || backingUp}
                  onClick={cancelClear}
                  autoFocus
                >
                  {COPY.cancel}
                </button>
              </div>
              {backupNote && (
                <p className="settings-form-note" role="status">
                  {backupNote}
                </p>
              )}
              {backupError && (
                <p className="settings-form-error" role="alert">
                  {backupError}
                </p>
              )}
              {localError && (
                <p className="settings-form-error" role="alert">
                  {localError}
                </p>
              )}
            </div>
          ) : (
            <button ref={clearTriggerRef} type="button" className="btn btn-danger btn-sm" onClick={openConfirm}>
              {cloud ? COPY.clearLocal : COPY.clearLocalOnly}
            </button>
          )}
        </SettingsRow>
        {localNote && (
          <div className="settings-form-foot">
            <p className="settings-form-note" role="status">
              {localNote}
            </p>
          </div>
        )}
      </SettingsGroup>
    </>
  );
}
