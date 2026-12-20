import { useEffect, useRef, useState } from 'react';
import { COPY, imageThumbLabel } from '../design/copy.ts';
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

function Thumb({ id, index, total, onOpen }: { id: string; index: number; total: number; onOpen: (id: string) => void }) {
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
      className="attachment-thumb h-24 w-24 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--line-hair)]"
      aria-label={imageThumbLabel(index, total)}
    >
      <img src={url} alt={COPY.imageAlt} className="h-full w-full object-cover" loading="lazy" />
    </button>
  );
}

function Lightbox({ id, onClose }: { id: string; onClose: () => void }) {
  const { url, error } = useAttachmentUrl(id, 'orig');
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeRef.current(); }
      if (e.key === 'Tab') { e.preventDefault(); dialog.focus(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = overflow;
      if (origin?.isConnected) origin.focus();
    };
  }, []);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={COPY.imageViewerLabel}
      className="lightbox fixed inset-0 z-50 flex items-center justify-center bg-[var(--ink)]/75 p-6"
      style={{ paddingBottom: 'max(3rem, calc(1.5rem + env(safe-area-inset-bottom, 0px)))' }}
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={COPY.imageLightboxClose}
        className="icon-btn lightbox-close"
        style={{
          position: 'fixed',
          top: 'max(12px, env(safe-area-inset-top, 0px))',
          right: 12,
          zIndex: 1,
          padding: '0 12px',
          borderRadius: 999,
          background: 'var(--bg)',
          color: 'var(--ink)',
          fontSize: 12,
          boxShadow: 'var(--shadow-md)',
        }}
      >
        {COPY.imageLightboxClose}
      </button>
      <div className="relative max-h-full max-w-full" onClick={(e) => e.stopPropagation()}>
        {url ? (
          <img src={url} alt={COPY.imageAlt} className="max-h-[85vh] max-w-[90vw] rounded-[var(--radius-sm)] object-contain" />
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
      <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-label={COPY.cardImagesLabel}>
        {ids.map((id, i) => (
          <Thumb key={id} id={id} index={i + 1} total={ids.length} onOpen={setOpenId} />
        ))}
      </div>
      {openId && <Lightbox id={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}
