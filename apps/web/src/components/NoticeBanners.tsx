import { COPY } from '../copy.ts';

/** 本地存储空间不足横幅（E6 状态覆盖 + E10 可恢复：导出 / 清理图片缓存） */
export function StorageFullBanner({ onExport, onClearCache }: { onExport: () => void; onClearCache: () => void }) {
  return (
    <div
      role="alert"
      className="mx-4 mt-2 flex flex-wrap items-center gap-2 rounded-[10px] border border-[var(--danger)] bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--ink)] md:mx-8"
    >
      <span className="min-w-0 flex-1">{COPY.storageFull}</span>
      <button
        type="button"
        onClick={onExport}
        className="min-h-[32px] rounded-[8px] border border-[var(--line-strong)] px-2 text-[13px] hover:bg-[var(--accent-soft)]"
      >
        {COPY.storageExport}
      </button>
      <button
        type="button"
        onClick={onClearCache}
        className="min-h-[32px] rounded-[8px] border border-[var(--line-strong)] px-2 text-[13px] hover:bg-[var(--accent-soft)]"
      >
        {COPY.storageClearCache}
      </button>
    </div>
  );
}

/** 浏览器不支持 OPFS 本地库时的明确提示（不静默降级） */
export function FallbackNotice() {
  return (
    <div
      role="status"
      className="mx-4 mt-2 rounded-[10px] border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-[12px] text-[var(--ink-muted)] md:mx-8"
    >
      {COPY.fallbackNotice}
    </div>
  );
}
