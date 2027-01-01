/** AppViewport 的 Android 输入入口装配（M185-04）：把两处移动输入坞的 props 装配从主视口拆出，保持视口文件行数预算 */
import type { ReactNode } from 'react';
import { statsDailyQuestion } from '../design/copy.ts';
import { MobileComposer } from '../components/composer/MobileComposer.tsx';
import { Composer } from '../components/notes/Composer.tsx';
import { ComposerDock } from '../components/notes/ComposerDock.tsx';
import type { TagCandidate } from '../domain/tags/tagCompletion.ts';
import type { MentionTarget } from '../domain/rich/mention.ts';

type ShowToast = (message: string, actionLabel?: string, action?: () => void) => void;
type CreateNote = (content: string, attachmentIds?: string[], unlockAt?: number | null) => void;

export interface HomeMobileComposerInput {
  onCreate: CreateNote;
  showToast: ShowToast;
  placeholderIndex: number;
  tags: TagCandidate[];
  mentionNotes: MentionTarget[];
  sharePrefill: string | null;
  onPrefillConsumed: () => void;
  now: number;
}

export function renderHomeMobileComposer(input: HomeMobileComposerInput): ReactNode {
  return (
    <MobileComposer
      onSubmit={input.onCreate}
      onError={input.showToast}
      placeholderIndex={input.placeholderIndex}
      tags={input.tags}
      mentionNotes={input.mentionNotes}
      prefill={input.sharePrefill}
      onPrefillConsumed={input.onPrefillConsumed}
      dailyQuestion={statsDailyQuestion(input.now)}
    />
  );
}

export interface DesktopComposerInput {
  enabled: boolean;
  onCreate: CreateNote;
  showToast: ShowToast;
  placeholderIndex: number;
  focusTick: number;
  tags: TagCandidate[];
  mentionNotes: MentionTarget[];
  sharePrefill: string | null;
  onPrefillConsumed: () => void;
  now: number;
  autoFocus: boolean;
}

/** 桌面端 / 浏览器保持顶部输入台（Android 壳返回 null，由底部输入坞接管） */
export function renderDesktopComposer(input: DesktopComposerInput): ReactNode {
  if (!input.enabled) return null;
  return (
    <ComposerDock>
      <Composer
        onSubmit={input.onCreate}
        onError={input.showToast}
        placeholderIndex={input.placeholderIndex}
        focusTick={input.focusTick}
        tags={input.tags}
        mentionNotes={input.mentionNotes}
        prefill={input.sharePrefill}
        onPrefillConsumed={input.onPrefillConsumed}
        dailyQuestion={statsDailyQuestion(input.now)}
        autoFocus={input.autoFocus}
      />
    </ComposerDock>
  );
}
