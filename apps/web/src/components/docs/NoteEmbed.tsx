/** 文档内嵌卡片块（M67-02 / M88-04）：只读摘要、标签与时间；实时读本地笔记，已删除显示占位不吞源文本；编辑态只读装饰。 */
import type { LocalNote } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { formatDocTime } from '../../domain/docs/markdown.ts';
import { splitCardTags } from '../../domain/notes/view.ts';

interface Props {
  noteId: string;
  label: string;
  note: LocalNote | null;
  onOpenNote?: (id: string) => void;
  /** 编辑态卡片嵌入：不可跳转、可点选块 */
  readOnly?: boolean;
}

const SUMMARY_LIMIT = 300;

export function NoteEmbed({ noteId, label, note, onOpenNote, readOnly = false }: Props) {
  if (!note || note.deletedAt !== null) {
    return (
      <div className="docs-note-embed is-missing" role="status">
        {DOCS_COPY.noteCardDeleted}
      </div>
    );
  }
  const { body, tags } = splitCardTags(note.content);
  const trimmed = body.trim();
  const summary = trimmed.length > SUMMARY_LIMIT ? `${trimmed.slice(0, SUMMARY_LIMIT).trimEnd()}…` : trimmed;
  const aria = label.trim().length > 0 ? label : DOCS_COPY.noteEmbedUntitled;
  const content = (
    <>
      <div className="docs-note-embed-body">{summary.length > 0 ? summary : DOCS_COPY.noteEmbedEmpty}</div>
      {tags.length > 0 && (
        <div className="docs-note-embed-tags">
          {tags.map((t) => (
            <span key={t.key} className="docs-note-embed-tag">{`#${t.name}`}</span>
          ))}
        </div>
      )}
      <div className="docs-note-embed-foot">
        <span>{formatDocTime(note.createdAt)}</span>
        {readOnly ? null : <span>{DOCS_COPY.noteEmbedHint}</span>}
      </div>
    </>
  );
  if (readOnly) {
    return (
      <div className="docs-note-embed docs-note-embed-readonly" role="group" aria-label={aria} data-note-id={noteId}>
        {content}
      </div>
    );
  }
  return (
    <a
      className="docs-note-embed"
      href={`#/note/${encodeURIComponent(noteId)}`}
      aria-label={aria}
      onClick={(e) => {
        if (!onOpenNote) return;
        e.preventDefault();
        onOpenNote(noteId);
      }}
    >
      {content}
    </a>
  );
}
