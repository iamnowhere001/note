/**
 * Android 手机壳输入入口（M185-04）：底部输入坞 + 全屏输入面板。
 * 面板内复用现有 Composer（富文本 / 标签补全 / 图片 / 时间胶囊 / 草稿机制不变），
 * 发送后保持面板展开可连续记录；收起保留草稿，坞上显示草稿摘要。
 */
import { useCallback, useEffect, useState } from 'react';
import type { TagCandidate } from '../../domain/tags/tagCompletion.ts';
import type { MentionTarget } from '../../domain/rich/mention.ts';
import { mobileDraftPreview } from '../../domain/notes/mobileDraft.ts';
import { haptic } from '../../app/haptics.ts';
import { consumeComposeOpen, subscribeComposeOpen } from '../../app/composeOpenBus.ts';
import { Composer } from '../notes/Composer.tsx';
import { MobileComposerDock } from './MobileComposerDock.tsx';
import { MobileComposeSheet } from './MobileComposeSheet.tsx';

interface Props {
  onSubmit: (content: string, attachmentIds?: string[], unlockAt?: number | null) => void;
  onError?: (message: string) => void;
  placeholderIndex: number;
  tags?: TagCandidate[];
  mentionNotes?: MentionTarget[];
  draftKey?: string;
  defaultTag?: string;
  prefill?: string | null;
  onPrefillConsumed?: () => void;
  dailyQuestion?: string | null;
}

function readDraft(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function MobileComposer({
  onSubmit,
  onError,
  placeholderIndex,
  tags = [],
  mentionNotes = [],
  draftKey = 'main',
  defaultTag,
  prefill = null,
  onPrefillConsumed,
  dailyQuestion = null,
}: Props) {
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState('');
  const [sentTick, setSentTick] = useState(0);
  const [closedTick, setClosedTick] = useState(0);

  // 面板收起后刷新坞上的草稿摘要（Composer 卸载时已把未落盘草稿同步写入 localStorage）
  useEffect(() => {
    if (open) return;
    setPreview(mobileDraftPreview(draftKey, defaultTag, readDraft));
  }, [open, draftKey, defaultTag, sentTick, closedTick]);
  // 面板退场动画结束、Composer 真正卸载后再补刷一次，拿到最后几个字的草稿
  const handleSheetClosed = useCallback(() => setClosedTick((n) => n + 1), []);

  // 预填（分享 / 回顾页「去输入台写」/ 搜索零结果写一张）：自动展开面板并聚焦
  useEffect(() => {
    if (!prefill) return;
    setOpen(true);
  }, [prefill]);

  // 原生「写一条」快捷方式（M185-05）：只由首页输入坞消费，挂载时补取挂起标记避免导航空档漏掉
  useEffect(() => {
    if (draftKey !== 'main') return;
    if (consumeComposeOpen()) setOpen(true);
    return subscribeComposeOpen(() => setOpen(true));
  }, [draftKey]);

  const openSheet = useCallback(() => {
    setOpen(true);
    haptic('selection');
  }, []);
  const closeSheet = useCallback(() => setOpen(false), []);
  const handleSubmit = useCallback(
    (content: string, attachmentIds?: string[], unlockAt?: number | null) => {
      onSubmit(content, attachmentIds, unlockAt);
      haptic('impact');
      setSentTick((n) => n + 1);
    },
    [onSubmit],
  );

  return (
    <>
      <MobileComposerDock preview={preview} onOpen={openSheet} />
      <MobileComposeSheet open={open} onClose={closeSheet} onClosed={handleSheetClosed}>
        <Composer
          key={draftKey}
          onSubmit={handleSubmit}
          onError={onError}
          placeholderIndex={placeholderIndex}
          defaultTag={defaultTag}
          draftKey={draftKey}
          tags={tags}
          mentionNotes={mentionNotes}
          prefill={prefill}
          onPrefillConsumed={onPrefillConsumed}
          dailyQuestion={dailyQuestion}
          completionDock
          autoFocus
        />
      </MobileComposeSheet>
    </>
  );
}
