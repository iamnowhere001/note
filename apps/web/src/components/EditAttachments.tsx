/** 编辑态附件条：已有图片缩略图（可移除）+ 本次新增的待保存图片（可移除）+ 处理中占位 */
import { COPY } from '../design/copy.ts';
import { NETWORK_COPY } from '../design/networkCopy.ts';
import { useAttachmentUrl } from '../hooks/useAttachmentUrl.ts';
import type { PendingImage } from '../hooks/useComposerImages.ts';

function ExistingThumb({ id, onRemove }: { id: string; onRemove: (id: string) => void }) {
  const { url, blocked, load } = useAttachmentUrl(id, 'thumb');
  return (
    <div className="relative h-16 w-16 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--line-hair)] bg-[var(--surface-2)]">
      {url ? (
        <img src={url} alt={COPY.imageAlt} className="h-full w-full object-cover" />
      ) : blocked ? (
        <button
          type="button"
          onClick={load}
          aria-label={NETWORK_COPY.imageBlockedAria}
          className="flex h-full w-full cursor-pointer items-center justify-center border border-dashed border-[var(--line-strong)] p-1 text-center text-[10.5px] leading-tight text-[var(--accent)]"
        >
          {NETWORK_COPY.imageBlockedAction}
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => onRemove(id)}
        aria-label={COPY.composerRemoveImage}
        className="composer-image-remove absolute top-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--ink)]/70 text-[11px] leading-none text-[var(--bg)]"
      >
        ×
      </button>
    </div>
  );
}

interface Props {
  existingIds: string[];
  pending: PendingImage[];
  processing: number;
  onRemoveExisting: (id: string) => void;
  onRemovePending: (id: string) => void;
}

export function EditAttachments({ existingIds, pending, processing, onRemoveExisting, onRemovePending }: Props) {
  if (existingIds.length === 0 && pending.length === 0 && processing === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={COPY.composerPendingImages}>
      {existingIds.map((id) => (
        <ExistingThumb key={id} id={id} onRemove={onRemoveExisting} />
      ))}
      {pending.map((img) => (
        <div
          key={img.id}
          className="relative h-16 w-16 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--line-hair)]"
        >
          <img src={img.previewUrl} alt={COPY.imageAlt} className="h-full w-full object-cover" />
          <button
            type="button"
            onClick={() => onRemovePending(img.id)}
            aria-label={COPY.composerRemoveImage}
            className="composer-image-remove absolute top-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--ink)]/70 text-[11px] leading-none text-[var(--bg)]"
          >
            ×
          </button>
        </div>
      ))}
      {processing > 0 && (
        <div className="flex h-16 w-16 items-center justify-center rounded-[var(--radius-sm)] border border-dashed border-[var(--line-hair)] text-[11px] text-[var(--ink-muted)]">
          {COPY.composerProcessing}
        </div>
      )}
    </div>
  );
}