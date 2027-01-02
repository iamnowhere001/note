import { COPY } from '../../design/copy.ts';
import type { PullSyncPhase } from '../../hooks/usePullSync.ts';

interface Props {
  phase: PullSyncPhase;
  offset: number;
}

/** Android 下拉同步轻指示（M197-01）：固定顶栏下方，不占笔记流布局；仅手势 / 本次同步期间出现 */
export function MobilePullSync({ phase, offset }: Props) {
  if (phase === 'idle') return null;
  const label = phase === 'ready' ? COPY.syncPullReady : phase === 'syncing' ? COPY.syncSyncing : COPY.syncPullHint;
  const opacity = phase === 'syncing' ? 1 : Math.min(1, Math.max(0.2, offset / 32));
  return (
    <div
      className={`mobile-pull-sync is-${phase}`}
      style={{
        transform: `translate3d(-50%, ${phase === 'syncing' ? 0 : offset}px, 0)`,
        opacity,
      }}
      role="status"
      aria-live="polite"
    >
      <span className="mobile-pull-sync-dot" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
