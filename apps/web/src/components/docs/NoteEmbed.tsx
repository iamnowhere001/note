/** 文档内嵌卡片块（M67-02）：只读摘要、标签与时间；实时读本地笔记，已删除显示占位不吞源文本。 */
import type { LocalNote } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { formatDocTime } from '../../domain/docs/markdown.ts';
import { splitCardTags } from '../../domain/notes/view.ts';

interface Props {
  noteId: string;
  label: string;
  note: LocalNote | null;
  onOpenNote?: (id: string) => void;
}

const SUMMARY_LIMIT = 300;

export function NoteEmbed({ noteId, label, note, onOpenNote }: Props) {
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
  return (
    <a
      className="docs-note-embed"
      href={`#/note/${encodeURIComponent(noteId)}`}
      aria-label={label.trim().length > 0 ? label : DOCS_COPY.noteEmbedUntitled}
      onClick={(e) => {
        if (!onOpenNote) return;
        e.preventDefault();
        onOpenNote(noteId);
      }}
    >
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
        <span>{DOCS_COPY.noteEmbedHint}</span>
      </div>
    </a>
  );
}
