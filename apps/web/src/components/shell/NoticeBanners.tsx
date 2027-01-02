import { runtimePlatform } from '../../app/runtime.ts';
import { COPY } from '../../design/copy.ts';

/** 本地存储空间不足横幅（E6 状态覆盖 + E10 可恢复：导出 / 清理图片缓存） */
export function StorageFullBanner({ onExport, onClearCache }: { onExport: () => void; onClearCache: () => void }) {
  return (
    <div className="notice-banner">
      <div
        role="alert"
        className="mt-3 flex flex-wrap items-center gap-2.5 rounded-[12px] border border-[var(--danger)]/50 bg-[var(--surface)] px-4 py-2.5 text-[13px] text-[var(--ink)] shadow-[var(--shadow-xs)]"
      >
        <span className="min-w-0 flex-1 leading-relaxed">{COPY.storageFull}</span>
        <button type="button" onClick={onExport} className="btn btn-line btn-sm shrink-0">
          {COPY.storageExport}
        </button>
        <button type="button" onClick={onClearCache} className="btn btn-line btn-sm shrink-0">
          {COPY.storageClearCache}
        </button>
      </div>
    </div>
  );
}

/**
 * 内容列顶部的状态轻提示：
 * - 网页版 / 主屏应用离线且未登录同步时说明本机照常可用（已登录同步时顶栏状态已显示「离线 · N 条待同步」，不重复）
 * - 浏览器不支持 OPFS 本地库时明确提示（不静默降级）
 */
export function WebNotices({ email, online, fallback }: { email: string | null; online: boolean; fallback: boolean }) {
  const offline = runtimePlatform() === 'web' && !online && email === null;
  const quietClass =
    'mt-3 rounded-[12px] border border-[var(--line-hair)] bg-[var(--surface)] px-4 py-2 text-[12px] leading-relaxed text-[var(--ink-muted)]';
  return (
    <>
      {offline && (
        <div className="notice-banner">
          <div role="status" className={quietClass}>
            {COPY.offlineNotice}
          </div>
        </div>
      )}
      {fallback && (
        <div className="notice-banner">
          <div role="status" className={quietClass}>
            {COPY.fallbackNotice}
          </div>
        </div>
      )}
    </>
  );
}
