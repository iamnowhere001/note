/** 应用级上下文作用域（自 App.tsx 拆出，保留组合根行数预算）：样式偏好 / 标签与提及候选 / 卡片文档回链目录。 */
import type { ReactNode } from 'react';
import { SmartPrefsProvider } from '../components/notes/SmartPrefs.tsx';
import { RichCandidatesProvider } from '../components/rich/RichCandidates.tsx';
import { DocDirectoryScope } from '../components/rich/DocDirectory.tsx';
import type { TagCandidate } from '../domain/tags/tagCompletion.ts';
import type { MentionTarget } from '../domain/rich/mention.ts';
import type { WebNoteStore } from '../store/web-store.ts';

interface Props {
  store: WebNoteStore;
  version: number;
  tags: TagCandidate[];
  mentionNotes: MentionTarget[];
  children: ReactNode;
}

export function AppScope({ store, version, tags, mentionNotes, children }: Props) {
  return (
    <SmartPrefsProvider>
      <RichCandidatesProvider tags={tags} mentionNotes={mentionNotes}>
        <DocDirectoryScope store={store} version={version}>
          {children}
        </DocDirectoryScope>
      </RichCandidatesProvider>
    </SmartPrefsProvider>
  );
}
