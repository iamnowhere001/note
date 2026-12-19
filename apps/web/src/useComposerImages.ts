import { useCallback, useRef, useState } from 'react';
import { COPY } from './copy.ts';
import { MAX_ATTACHMENTS } from './attachment-format.ts';

export interface PendingImage {
  id: string;
  previewUrl: string;
}

/** 输入台图片选择：动态加载图片处理模块，逐张压缩/缩略图/落盘，发送时只带附件 id */
export function useComposerImages(onError: (message: string) => void) {
  const [images, setImages] = useState<PendingImage[]>([]);
  const [processing, setProcessing] = useState(0);
  const imagesRef = useRef<PendingImage[]>([]);
  imagesRef.current = images;

  const addFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const incoming = [...fileList];
      if (incoming.length === 0) return;
      const room = MAX_ATTACHMENTS - imagesRef.current.length;
      if (room <= 0) {
        onError(COPY.composerImageLimit);
        return;
      }
      if (incoming.length > room) onError(COPY.composerImageLimit);
      const chosen = incoming.slice(0, room);
      for (const file of chosen) {
        setProcessing((n) => n + 1);
        try {
          const { processImageFile } = await import('./image-process.ts');
          const processed = await processImageFile(file);
          setImages((prev) => [...prev, { id: processed.record.id, previewUrl: processed.previewUrl }]);
        } catch (err) {
          onError(err instanceof Error ? err.message : COPY.imageProcessFailed);
        } finally {
          setProcessing((n) => n - 1);
        }
      }
    },
    [onError],
  );

  const removeImage = useCallback((id: string) => {
    setImages((prev) => {
      const hit = prev.find((p) => p.id === id);
      if (hit) URL.revokeObjectURL(hit.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  }, []);

  const clearImages = useCallback(() => {
    setImages((prev) => {
      for (const p of prev) URL.revokeObjectURL(p.previewUrl);
      return [];
    });
  }, []);

  return { images, processing, addFiles, removeImage, clearImages };
}
