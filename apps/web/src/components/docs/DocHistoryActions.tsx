/** 选中历史版本后的操作条（M68-05）：恢复此版本 / 复制 Markdown 源 / 返回当前文档。 */
import type { DocHistoryEntry } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { copyText } from '../../app/clipboard.ts';

interface Props {
  entry: DocHistoryEntry;
  onRestore: (entry: DocHistoryEntry) => void;
  onBack: () => void;
}

export function DocHistoryActions({ entry, onRestore, onBack }: Props) {
  return (
    <div className="docs-history-actions" role="group" aria-label={DOCS_COPY.docsHistoryTitle}>
      <button type="button" className="docs-history-restore" onClick={() => onRestore(entry)}>
        {DOCS_COPY.docsHistoryRestore}
      </button>
      <button
        type="button"
        className="docs-history-copy"
        onClick={() => {
          void copyText(entry.content);
        }}
      >
        {DOCS_COPY.docsHistoryCopy}
      </button>
      <button type="button" className="docs-history-cancel" onClick={onBack}>
        {DOCS_COPY.docsHistoryBackCurrent}
      </button>
    </div>
  );
}
