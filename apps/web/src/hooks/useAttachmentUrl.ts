/** 附件图片加载 Hook：本机/缓存命中直接显示；关闭「自动加载网络图片」时返回 blocked，由界面显示占位并支持点击单独加载 */
import { useCallback, useEffect, useState } from 'react';
import { COPY } from '../design/copy.ts';
import { ImageNetworkBlockedError, loadAttachmentUrl } from '../store/attachments.ts';
import { useAutoLoadImages } from './useNetworkPrefs.ts';

interface AttachmentUrlState {
  url: string | null;
  error: string | null;
  /** 未自动下载（关闭自动加载且本机/缓存没有），等用户点击 */
  blocked: boolean;
}

export function useAttachmentUrl(id: string, kind: 'orig' | 'thumb') {
  const autoLoad = useAutoLoadImages();
  // 记录被手动点击加载的图片键：切换卡片/原图时自动失效，不会把上一次的手动加载带到下一张
  const [manualKey, setManualKey] = useState<string | null>(null);
  const key = `${id}:${kind}`;
  const manual = manualKey === key;
  const [state, setState] = useState<AttachmentUrlState>({ url: null, error: null, blocked: false });

  useEffect(() => {
    let cancelled = false;
    setState({ url: null, error: null, blocked: false });
    loadAttachmentUrl(id, kind, { allowNetwork: manual })
      .then((url) => {
        if (!cancelled) setState({ url, error: null, blocked: false });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ImageNetworkBlockedError) {
          setState({ url: null, error: null, blocked: true });
          return;
        }
        setState({ url: null, error: err instanceof Error ? err.message : COPY.imageLoadFailed, blocked: false });
      });
    return () => {
      cancelled = true;
    };
  }, [id, kind, manual, autoLoad]);

  const load = useCallback(() => setManualKey(key), [key]);

  return { ...state, load };
}