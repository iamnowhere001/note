/** 快捷小窗待发送图片条：缩略图 + 移除 + 处理中占位（复用输入台视觉） */
import { COPY } from '../design/copy.ts';
import type { PendingImage } from '../hooks/useComposerImages.ts';

interface Props {
  images: PendingImage[];
  processing: number;
  onRemove: (id: string) => void;
}

export function CaptureImages({ images, processing, onRemove }: Props) {
  if (images.length === 0 && processing === 0) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-2" aria-label={COPY.captureImageHint}>
      {images.map((img) => (
        <div key={img.id} className="relative h-14 w-14 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--line-hair)]">
          <img src={img.previewUrl} alt="" className="h-full w-full object-cover" />
          <button
            type="button"
            onClick={() => onRemove(img.id)}
            aria-label={COPY.captureRemoveImage}
            className="absolute top-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--ink)]/70 text-[11px] leading-none text-[var(--bg)]"
          >
            ×
          </button>
        </div>
      ))}
      {processing > 0 && (
        <div className="flex h-14 w-14 items-center justify-center rounded-[var(--radius-sm)] border border-dashed border-[var(--line-hair)] text-[10.5px] text-[var(--ink-muted)]">
          {COPY.captureImageProcessing}
        </div>
      )}
    </div>
  );
}
