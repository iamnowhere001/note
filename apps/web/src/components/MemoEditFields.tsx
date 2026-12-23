/** 卡片编辑态：富文本正文 + 与输入台同构的工具行（# 标签 / 图片 / Aa 格式 / 列表 / @ 提及），保存时一并写回附件。
 *  只在卡片进入编辑时挂载，候选由 RichCandidatesProvider 提供，标签补全与 @提及 补全不出现当前卡片。 */
import { useRef, useState } from 'react';
import { HARD_LENGTH_LIMIT } from '@note/core';
import { composerCountLabel, COPY, lengthLimitOver } from '../design/copy.ts';
import { MAX_ATTACHMENTS } from '../domain/transfer/attachment-format.ts';
import { richVisibleLength } from '../domain/rich/richText.ts';
import { useComposerImages } from '../hooks/useComposerImages.ts';
import { EditAttachments } from './EditAttachments.tsx';
import { IconSend } from './Icon.tsx';
import { RichEditor, type RichEditorHandle } from './rich/RichEditor.tsx';
import { RichFormatBar } from './rich/RichFormatBar.tsx';
import { INITIAL_FORMAT_STATE, type FormatCommand, type FormatState } from './rich/richSelection.ts';
import { useRichCandidates } from './rich/RichCandidates.tsx';
import { RichTools } from './rich/RichTools.tsx';

interface Props {
  noteId: string;
  initialContent: string;
  initialAttachmentIds: string[];
  onSave: (content: string, attachmentIds: string[]) => void;
  onCancel: () => void;
}

export function MemoEditFields({ noteId, initialContent, initialAttachmentIds, onSave, onCancel }: Props) {
  const getCandidates = useRichCandidates();
  const candidatesRef = useRef<ReturnType<typeof getCandidates> | null>(null);
  if (candidatesRef.current === null) candidatesRef.current = getCandidates();
  const candidates = candidatesRef.current;
  const [draft, setDraft] = useState(initialContent);
  const [existingIds, setExistingIds] = useState(initialAttachmentIds);
  const [formatOpen, setFormatOpen] = useState(false);
  const [formatState, setFormatState] = useState<FormatState>(INITIAL_FORMAT_STATE);
  const [error, setError] = useState<string | null>(null);
  const editorRef = useRef<RichEditorHandle>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { images, processing, addFiles, removeImage } = useComposerImages(setError, existingIds.length);
  const length = richVisibleLength(draft);
  const tooLong = length > HARD_LENGTH_LIMIT;
  const total = existingIds.length + images.length;
  const canSave = !tooLong && processing === 0 && draft.trim().length > 0;

  const exec = (cmd: FormatCommand) => editorRef.current?.exec(cmd);
  const save = () => {
    if (!canSave) return;
    onSave(draft.trim(), [...existingIds, ...images.map((i) => i.id)]);
  };

  return (
    <>
      <RichEditor
        ref={editorRef}
        value={draft}
        onChange={setDraft}
        ariaLabel={COPY.editCardInput}
        autoFocus
        maxHeight={520}
        tags={candidates.tags}
        mentionTargets={candidates.mentionNotes}
        excludeMentionId={noteId}
        onSubmit={save}
        onEscape={onCancel}
        onFormatStateChange={setFormatState}
        onPasteImages={(files) => void addFiles(files)}
        className="memo-content memo-edit w-full"
      />
      {formatOpen && (
        <RichFormatBar
          className="mt-1.5"
          state={formatState}
          onExec={exec}
          onDivider={() => editorRef.current?.insertDivider()}
        />
      )}
      <EditAttachments
        existingIds={existingIds}
        pending={images}
        processing={processing}
        onRemoveExisting={(id) => setExistingIds((prev) => prev.filter((x) => x !== id))}
        onRemovePending={removeImage}
      />
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;
          if (files) void addFiles(files);
          e.target.value = '';
        }}
      />
      {error && (
        <p className="mt-1 text-[12px] text-[var(--danger)]" role="status">
          {error}
        </p>
      )}
      <div className="memo-edit-bar">
        {tooLong && (
          <span role="alert" className="text-[var(--danger)]">
            {lengthLimitOver(length)}
          </span>
        )}
        <RichTools
          state={formatState}
          formatOpen={formatOpen}
          onToggleFormat={() => setFormatOpen((v) => !v)}
          onExec={exec}
          onInsertTag={() => editorRef.current?.insertText('#', { spaceBefore: true })}
          onInsertMention={() => editorRef.current?.insertText('@', { spaceBefore: true })}
          onPickImage={() => fileRef.current?.click()}
          imageDisabled={processing > 0 || total >= MAX_ATTACHMENTS}
        />
        <div className="memo-edit-actions">
          <span className="memo-edit-count tabular" aria-label={composerCountLabel(length)}>
            {length}
          </span>
          <button type="button" className="btn btn-text btn-sm" onClick={onCancel}>
            {COPY.cancel}
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm composer-send memo-edit-send"
            onClick={save}
            disabled={!canSave}
            aria-label={COPY.save}
            title={COPY.save}
          >
            <IconSend size={16} />
          </button>
        </div>
      </div>
    </>
  );
}