import { useEffect, useState } from 'react';
import { COPY } from '../design/copy.ts';
import { loadAttachmentUrl } from '../domain/transfer/attachments.ts';

function useAttachmentUrl(id: string, kind: 'orig' | 'thumb'): { url: string | null; error: string | null } {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    setError(null);
    loadAttachmentUrl(id, kind)
      .then((u) => {
        if (!cancelled) setUrl(u);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : COPY.imageLoadFailed);
      });
    return () => {
      cancelled = true;
    };
  }, [id, kind]);
  return { url, error };
}

function Thumb({ id, onOpen }: { id: string; onOpen: (id: string) => void }) {
  const { url, error } = useAttachmentUrl(id, 'thumb');
  if (!url) {
    return (
      <div className="flex h-24 w-24 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--line-hair)] bg-[var(--surface-2)] p-1 text-center text-[11px] text-[var(--ink-muted)]">
        {error ?? COPY.imageLoading}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onOpen(id)}
      className="h-24 w-24 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--line-hair)]"
      aria-label="查看原图"
    >
      <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
    </button>
  );
}

function Lightbox({ id, onClose }: { id: string; onClose: () => void }) {
  const { url, error } = useAttachmentUrl(id, 'orig');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="原图"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--ink)]/75 p-6"
      onClick={onClose}
    >
      <div className="relative max-h-full max-w-full" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={onClose}
          aria-label={COPY.imageLightboxClose}
          className="absolute -top-9 right-0 rounded-full bg-[var(--bg)] px-2.5 py-1 text-[12px] text-[var(--ink)]"
        >
          {COPY.imageLightboxClose}
        </button>
        {url ? (
          <img src={url} alt="" className="max-h-[85vh] max-w-[90vw] rounded-[var(--radius-sm)] object-contain" />
        ) : (
          <div className="rounded-[var(--radius-sm)] bg-[var(--bg)] px-6 py-10 text-[13px] text-[var(--ink-muted)]">
            {error ?? COPY.imageLoading}
          </div>
        )}
      </div>
    </div>
  );
}

export function AttachmentGrid({ ids }: { ids: string[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (ids.length === 0) return null;
  return (
    <>
      <div className="mt-2.5 flex flex-wrap gap-2" aria-label="卡片图片">
        {ids.map((id) => (
          <Thumb key={id} id={id} onOpen={setOpenId} />
        ))}
      </div>
      {openId && <Lightbox id={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}
