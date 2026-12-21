import { useCallback, useRef, useState } from 'react';
import { COPY } from '../design/copy.ts';
import { MAX_ATTACHMENTS } from '../domain/transfer/attachment-format.ts';

export interface PendingImage {
  id: string;
  previewUrl: string;
}

/** 输入台/卡片编辑态图片选择：动态加载图片处理模块，逐张压缩/缩略图/落盘，发送时只带附件 id；reserved 为已占用的附件名额（编辑态已有图片数） */
export function useComposerImages(onError: (message: string) => void, reserved = 0) {
  const [images, setImages] = useState<PendingImage[]>([]);
  const [processing, setProcessing] = useState(0);
  const imagesRef = useRef<PendingImage[]>([]);
  imagesRef.current = images;
  /** 已占用名额 = 已展示图片 + 仍在处理中的图片（同步记账，避免两批选择并发时超限） */
  const slotsRef = useRef(0);
  /** 正在处理的图片数：清空列表时保留这些名额，处理完成或失败后再结算 */
  const inFlightRef = useRef(0);

  const addFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const incoming = [...fileList];
      if (incoming.length === 0) return;
      const room = MAX_ATTACHMENTS - reserved - slotsRef.current;
      if (room <= 0) {
        onError(COPY.composerImageLimit);
        return;
      }
      if (incoming.length > room) onError(COPY.composerImageLimit);
      const chosen = incoming.slice(0, room);
      slotsRef.current += chosen.length;
      inFlightRef.current += chosen.length;
      for (const file of chosen) {
        setProcessing((n) => n + 1);
        let ok = false;
        try {
          const { processImageFile } = await import('../domain/transfer/image-process.ts');
          const processed = await processImageFile(file);
          setImages((prev) => [...prev, { id: processed.record.id, previewUrl: processed.previewUrl }]);
          ok = true;
        } catch (err) {
          onError(err instanceof Error ? err.message : COPY.imageProcessFailed);
        } finally {
          inFlightRef.current -= 1;
          if (!ok) slotsRef.current = Math.max(0, slotsRef.current - 1);
          setProcessing((n) => n - 1);
        }
      }
    },
    [onError, reserved],
  );

  const removeImage = useCallback((id: string) => {
    if (imagesRef.current.some((p) => p.id === id)) slotsRef.current = Math.max(0, slotsRef.current - 1);
    setImages((prev) => {
      const hit = prev.find((p) => p.id === id);
      if (hit) URL.revokeObjectURL(hit.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  }, []);

  const clearImages = useCallback(() => {
    // 只保留仍在处理中的名额；已展示图片被清空后释放
    slotsRef.current = inFlightRef.current;
    setImages((prev) => {
      for (const p of prev) URL.revokeObjectURL(p.previewUrl);
      return [];
    });
  }, []);

  return { images, processing, addFiles, removeImage, clearImages };
}