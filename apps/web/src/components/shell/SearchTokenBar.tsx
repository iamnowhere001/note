/** 搜索条件 chips + 「存为主题」入口与保存表单（从 SearchOverlay 拆出的既有职责，给 M173-03 腾行数） */
import { COPY } from '../../design/copy.ts';
import { searchTokenLabel } from '../../domain/search/searchCompletion.ts';
import type { TopicMutationResult } from '../../types.ts';
import { SearchSaveForm } from './SearchSaveForm.tsx';

interface Props {
  tokens: string[];
  query: string;
  saveOpen: boolean;
  onSaveOpen: (open: boolean) => void;
  onRemove: (next: string) => void;
  onSave: (name: string) => TopicMutationResult;
}

export function SearchTokenBar({ tokens, query, saveOpen, onSaveOpen, onRemove, onSave }: Props) {
  if (tokens.length === 0) return null;
  return (
    <>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {tokens.map((t, i) => (
          <button
            key={`${t}-${i}`}
            type="button"
            onClick={() => onRemove(tokens.filter((_, j) => j !== i).join(' '))}
            className="chip cursor-pointer transition-colors hover:bg-[var(--accent-soft)]"
            title={COPY.searchRemoveCondition}
          >
            {searchTokenLabel(t)} ×
          </button>
        ))}
        {!saveOpen && (
          <button type="button" onClick={() => onSaveOpen(true)} className="btn btn-text btn-sm ml-auto">
            {COPY.topicSave}
          </button>
        )}
      </div>
      {saveOpen && <SearchSaveForm query={query} onSave={onSave} onCancel={() => onSaveOpen(false)} />}
    </>
  );
}
