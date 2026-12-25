import { COPY } from '../../design/copy.ts';

/** 本地存储空间不足横幅（E6 状态覆盖 + E10 可恢复：导出 / 清理图片缓存） */
export function StorageFullBanner({ onExport, onClearCache }: { onExport: () => void; onClearCache: () => void }) {
  return (
    <div className="mx-auto w-full max-w-[760px] px-4 md:px-8">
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

/** 浏览器不支持 OPFS 本地库时的明确提示（不静默降级） */
export function FallbackNotice() {
  return (
    <div className="mx-auto w-full max-w-[760px] px-4 md:px-8">
      <div
        role="status"
        className="mt-3 rounded-[12px] border border-[var(--line-hair)] bg-[var(--surface)] px-4 py-2 text-[12px] leading-relaxed text-[var(--ink-muted)]"
      >
        {COPY.fallbackNotice}
      </div>
    </div>
  );
}