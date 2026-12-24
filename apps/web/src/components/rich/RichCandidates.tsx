/** 笔记编辑态所需的标签/提及候选：用稳定引用的 ref 容器提供，避免每新增一张笔记都让所有笔记重渲染。 */
import { createContext, useContext, useMemo, useRef, type ReactNode } from 'react';
import type { TagCandidate } from '../../domain/tags/tagCompletion.ts';
import type { MentionTarget } from '../../domain/rich/mention.ts';

export interface RichCandidatesValue {
  tags: TagCandidate[];
  mentionNotes: MentionTarget[];
}

const EMPTY: RichCandidatesValue = { tags: [], mentionNotes: [] };
const Ctx = createContext<{ get: () => RichCandidatesValue }>({ get: () => EMPTY });

export function RichCandidatesProvider({ tags, mentionNotes, children }: RichCandidatesValue & { children: ReactNode }) {
  const ref = useRef<RichCandidatesValue>({ tags, mentionNotes });
  ref.current = { tags, mentionNotes };
  const value = useMemo(() => ({ get: () => ref.current }), []);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** 返回稳定的取值函数；进入编辑时调用一次即可拿到当时最新的候选 */
export function useRichCandidates(): () => RichCandidatesValue {
  return useContext(Ctx).get;
}