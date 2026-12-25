/** 设置 · 同步（连接信息折叠区）：云端空间用量条（进入页面拉一次 /api/v1/usage，失败静默降级） */
import { useEffect, useState } from 'react';
import { fetchUsage, type UsageInfo } from '../../api/api.ts';
import { COPY } from '../../design/copy.ts';
import { spaceUsedLabel } from '../../design/settingsSyncViewCopy.ts';
import { SettingsRow } from './SettingsPrimitives.tsx';

export function SyncSpaceRow({ serverUrl }: { serverUrl: string }) {
  const [usage, setUsage] = useState<UsageInfo | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void fetchUsage(serverUrl)
      .then((u) => {
        if (!cancelled) setUsage(u);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [serverUrl]);
  const desc = loading
    ? COPY.syncSpaceLoading
    : usage
      ? spaceUsedLabel(usage.approxDbBytes, usage.limitBytes)
      : COPY.syncSpaceUnavailable;
  const pct = usage && usage.limitBytes > 0 ? Math.min(100, Math.max(0, (usage.approxDbBytes / usage.limitBytes) * 100)) : 0;
  return (
    <SettingsRow stack title={COPY.syncSpaceLabel} desc={desc}>
      {usage && (
        <>
          <div
            className="settings-storage-meter"
            role="progressbar"
            aria-label={COPY.syncSpaceLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pct)}
          >
            <span className="settings-storage-meter-fill" style={{ width: `${pct.toFixed(1)}%` }} />
          </div>
          {usage.freeTierNote && <p className="settings-footnote">{usage.freeTierNote}</p>}
        </>
      )}
    </SettingsRow>
  );
}