import { COPY, syncStatusHint } from '../../design/copy.ts';
import { IconCloud, IconCloudOff } from '../icons/Icon.tsx';

export interface SyncStatusButtonProps {
  /** 同步状态文案（仅本机 / 离线 · N 条待同步 / 同步中… / 已同步 / 协议过旧提示）；空字符串时不渲染 */
  statusText: string;
  /** 同步出错时图标用警示色 */
  statusError: boolean;
  /** 正在同步：云图标轻呼吸 */
  syncing: boolean;
  /** 点击进入设置 · 同步 */
  onOpenSyncSettings: () => void;
}

/** 侧栏品牌行里的同步状态图标：悬停气泡提示当前状态与入口，点击进入同步设置 */
export function SyncStatusButton({ statusText, statusError, syncing, onOpenSyncSettings }: SyncStatusButtonProps) {
  if (!statusText) return null;
  const tone = statusError ? 'text-[var(--danger)]' : statusText === COPY.syncDone ? 'text-[var(--accent)]' : '';
  const hint = syncStatusHint(statusText);
  return (
    <>
      <button
        type="button"
        onClick={onOpenSyncSettings}
        data-view-prefetch="settings"
        aria-label={hint}
        className={`icon-btn sidebar-icon side-tip-host ${tone}`}
      >
        {statusText === COPY.localOnly ? (
          <IconCloudOff />
        ) : (
          <IconCloud className={syncing ? 'animate-pulse motion-reduce:animate-none' : undefined} />
        )}
        <span className="side-tip" aria-hidden="true">
          {hint}
        </span>
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        {statusText}
      </span>
    </>
  );
}