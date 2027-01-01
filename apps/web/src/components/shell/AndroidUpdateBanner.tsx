/** Android 壳 GitHub 新版本横幅（M185-05）：发现新版本时贴在横幅区，点「去下载」经 open_url 拉起系统浏览器 */
import { COPY, androidUpdateBanner } from '../../design/copy.ts';
import { openExternalUrl } from '../../app/externalLink.ts';
import { dismissAndroidUpdate, useAndroidUpdate } from '../../hooks/useAndroidUpdate.ts';

export function AndroidUpdateBanner() {
  const update = useAndroidUpdate();
  if (update.phase !== 'available' || !update.latest || update.dismissed) return null;
  const { version, url } = update.latest;
  return (
    <div className="notice-banner">
      <div
        role="status"
        className="mt-3 flex items-center gap-2.5 rounded-[12px] border border-[var(--line-hair)] bg-[var(--surface)] px-4 py-2.5 text-[13px] leading-relaxed text-[var(--ink)] shadow-[var(--shadow-xs)]"
      >
        <span className="min-w-0 flex-1">{androidUpdateBanner(version)}</span>
        <button type="button" className="btn btn-primary btn-sm shrink-0" onClick={() => openExternalUrl(url)}>
          {COPY.androidUpdateDownload}
        </button>
        <button type="button" className="btn btn-line btn-sm shrink-0" onClick={dismissAndroidUpdate}>
          {COPY.androidUpdateDismiss}
        </button>
      </div>
    </div>
  );
}
