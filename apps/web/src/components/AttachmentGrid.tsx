import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type TouchEvent as ReactTouchEvent } from 'react';
import { createPortal } from 'react-dom';
import { COPY, imageCounterLabel, imageThumbLabel } from '../design/copy.ts';
import { loadAttachmentUrl } from '../store/attachments.ts';
import lightboxCss from '../styles/lightbox.css?inline';
import { IconChevron, IconClose, IconFit, IconRotate, IconZoomIn, IconZoomOut } from './Icon.tsx';

const ZOOM_STEPS = [1, 1.5, 2, 3, 4] as const;
const SWIPE_THRESHOLD = 48;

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

function Thumb({ id, index, total, onOpen }: { id: string; index: number; total: number; onOpen?: () => void }) {
  const { url, error } = useAttachmentUrl(id, 'thumb');
  if (!url) {
    return (
      <div className="flex h-24 w-24 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--line-hair)] bg-[var(--surface-2)] p-1 text-center text-[11px] text-[var(--ink-muted)]">
        {error ?? COPY.imageLoading}
      </div>
    );
  }
  const img = <img src={url} alt={COPY.imageAlt} className="h-full w-full object-cover" loading="lazy" draggable={false} />;
  if (!onOpen) {
    return (
      <div className="attachment-thumb h-24 w-24 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--line-hair)]">
        {img}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      className="attachment-thumb h-24 w-24 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--line-hair)]"
      aria-label={imageThumbLabel(index, total)}
    >
      {img}
    </button>
  );
}

interface LightboxProps {
  ids: string[];
  index: number;
  onNavigate: (index: number) => void;
  onClose: () => void;
}

/** 原图查看器：挂到 body（避免卡片 hover 的 transform 把 fixed 弹层困在卡片盒子里），支持多图切换 / 缩放 / 旋转 */
function Lightbox({ ids, index, onNavigate, onClose }: LightboxProps) {
  const id = ids[index]!;
  const total = ids.length;
  const { url, error } = useAttachmentUrl(id, 'orig');
  const [zoomIdx, setZoomIdx] = useState(0);
  const [rotate, setRotate] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const navRef = useRef({ index, total, onNavigate });
  navRef.current = { index, total, onNavigate };
  const zoom = ZOOM_STEPS[zoomIdx]!;

  // 查看器样式只在打开时注入：不占首屏 CSS 预算（与 settings.css / conflicts.css 同一做法）
  useLayoutEffect(() => {
    const style = document.createElement('style');
    style.dataset.lightboxCss = '';
    style.textContent = lightboxCss;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeRef.current();
        return;
      }
      if (e.key === 'Tab') {
        const items = [...dialog.querySelectorAll<HTMLElement>('button:not(:disabled)')];
        if (items.length === 0) {
          e.preventDefault();
          dialog.focus();
          return;
        }
        const first = items[0]!;
        const last = items[items.length - 1]!;
        const active = document.activeElement;
        if (e.shiftKey && (active === first || active === dialog)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (active === last || active === dialog)) {
          e.preventDefault();
          first.focus();
        }
        return;
      }
      const cur = navRef.current;
      if (cur.total > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        const step = e.key === 'ArrowLeft' ? -1 : 1;
        cur.onNavigate((cur.index + step + cur.total) % cur.total);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = overflow;
      if (origin?.isConnected) origin.focus({ preventScroll: true });
    };
  }, []);

  // 切到另一张时复位缩放 / 旋转 / 拖动
  useEffect(() => {
    setZoomIdx(0);
    setRotate(0);
    setPan({ x: 0, y: 0 });
    setDragging(false);
    dragRef.current = null;
  }, [id]);

  useEffect(() => {
    if (zoom === 1) {
      setPan({ x: 0, y: 0 });
      dragRef.current = null;
      setDragging(false);
    }
  }, [zoom]);

  const navigate = (next: number) => onNavigate((next + total) % total);
  const zoomIn = () => setZoomIdx((i) => Math.min(i + 1, ZOOM_STEPS.length - 1));
  const zoomOut = () => setZoomIdx((i) => Math.max(i - 1, 0));
  const rotateImg = () => setRotate((r) => (r + 90) % 360);
  const reset = () => {
    setZoomIdx(0);
    setRotate(0);
    setPan({ x: 0, y: 0 });
  };
  const toggleZoom = () => {
    if (zoomIdx === 0) setZoomIdx(2);
    else reset();
  };
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

  const onPointerDown = (e: ReactPointerEvent<HTMLImageElement>) => {
    if (zoom <= 1) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y };
    setDragging(true);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLImageElement>) => {
    const d = dragRef.current;
    if (!d) return;
    setPan({ x: d.ox + e.clientX - d.sx, y: d.oy + e.clientY - d.sy });
  };
  const endDrag = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
  };
  const onTouchStart = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (zoom > 1 || total < 2) return;
    const t = e.touches[0];
    touchRef.current = t ? { x: t.clientX, y: t.clientY } : null;
  };
  const onTouchEnd = (e: ReactTouchEvent<HTMLDivElement>) => {
    const start = touchRef.current;
    touchRef.current = null;
    if (!start || zoom > 1 || total < 2) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) navigate(index + (dx > 0 ? -1 : 1));
  };

  return createPortal(
    <div
      ref={ref}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={COPY.imageViewerLabel}
      className="lightbox"
      onClick={() => closeRef.current()}
    >
      <div className="lightbox-top">
        {total > 1 && (
          <span className="lightbox-count tabular" aria-live="polite">
            {imageCounterLabel(index + 1, total)}
          </span>
        )}
        <button
          type="button"
          className="lightbox-btn lightbox-close"
          aria-label={COPY.imageLightboxClose}
          onClick={(e) => {
            stop(e);
            closeRef.current();
          }}
        >
          <IconClose size={20} />
        </button>
      </div>

      {total > 1 && (
        <button
          type="button"
          className="lightbox-btn lightbox-nav is-prev"
          aria-label={COPY.imageViewerPrev}
          onClick={(e) => {
            stop(e);
            navigate(index - 1);
          }}
        >
          <IconChevron size={22} className="rotate-180" />
        </button>
      )}

      <div className="lightbox-stage" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {url ? (
          <img
            key={id}
            src={url}
            alt={COPY.imageAlt}
            draggable={false}
            className={`lightbox-img${zoom > 1 ? ' is-zoomed' : ''}${dragging ? ' is-dragging' : ''}`}
            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotate}deg)` }}
            onDoubleClick={(e) => {
              stop(e);
              toggleZoom();
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onClick={stop}
          />
        ) : (
          <div className="lightbox-placeholder" onClick={stop}>
            {error ?? COPY.imageLoading}
          </div>
        )}
      </div>

      {total > 1 && (
        <button
          type="button"
          className="lightbox-btn lightbox-nav is-next"
          aria-label={COPY.imageViewerNext}
          onClick={(e) => {
            stop(e);
            navigate(index + 1);
          }}
        >
          <IconChevron size={22} />
        </button>
      )}

      <div className="lightbox-bar" role="toolbar" aria-label={COPY.imageViewerToolbar} onClick={stop}>
        <button
          type="button"
          className="lightbox-btn"
          aria-label={COPY.imageViewerZoomOut}
          disabled={zoomIdx === 0}
          onClick={zoomOut}
        >
          <IconZoomOut size={18} />
        </button>
        <span className="lightbox-zoom" aria-live="polite">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          className="lightbox-btn"
          aria-label={COPY.imageViewerZoomIn}
          disabled={zoomIdx === ZOOM_STEPS.length - 1}
          onClick={zoomIn}
        >
          <IconZoomIn size={18} />
        </button>
        <span className="lightbox-bar-sep" aria-hidden="true" />
        <button type="button" className="lightbox-btn" aria-label={COPY.imageViewerRotate} onClick={rotateImg}>
          <IconRotate size={18} />
        </button>
        <button
          type="button"
          className="lightbox-btn"
          aria-label={COPY.imageViewerReset}
          disabled={zoomIdx === 0 && rotate === 0}
          onClick={reset}
        >
          <IconFit size={18} />
        </button>
      </div>
    </div>,
    document.body,
  );
}

export function AttachmentGrid({ ids, selectable = false }: { ids: string[]; selectable?: boolean }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  if (ids.length === 0) return null;
  return (
    <>
      <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-label={COPY.cardImagesLabel}>
        {ids.map((id, i) => (
          <Thumb
            key={id}
            id={id}
            index={i + 1}
            total={ids.length}
            onOpen={selectable ? undefined : () => setOpenIndex(i)}
          />
        ))}
      </div>
      {openIndex !== null && ids[openIndex] && (
        <Lightbox ids={ids} index={openIndex} onNavigate={setOpenIndex} onClose={() => setOpenIndex(null)} />
      )}
    </>
  );
}