/** 笔记编辑态：富文本正文 + 与输入台同构的工具行（# 标签 / 图片 / Aa 格式 / 列表 / @ 提及），保存时一并写回附件。
 *  只在笔记进入编辑时挂载，候选由 RichCandidatesProvider 提供，标签补全与 @提及 补全不出现当前笔记。 */
import { useRef, useState } from 'react';
import { HARD_LENGTH_LIMIT } from '@note/core';
import { composerCountLabel, COPY, lengthLimitOver } from '../../design/copy.ts';
import { MAX_ATTACHMENTS } from '../../domain/transfer/attachment-format.ts';
import { richVisibleLength } from '../../domain/rich/richText.ts';
import { useComposerImages } from '../../hooks/useComposerImages.ts';
import { EditAttachments } from './EditAttachments.tsx';
import type { RichEditorHandle } from '../rich/RichEditor.tsx';
import { RichComposerField } from '../rich/RichComposerField.tsx';
import { RichSubmitButton } from '../rich/RichSubmitButton.tsx';
import { useRichCandidates } from '../rich/RichCandidates.tsx';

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
  const [error, setError] = useState<string | null>(null);
  const editorRef = useRef<RichEditorHandle>(null);
  const { images, processing, addFiles, removeImage } = useComposerImages(setError, existingIds.length);
  const length = richVisibleLength(draft);
  const tooLong = length > HARD_LENGTH_LIMIT;
  const total = existingIds.length + images.length;
  const canSave = !tooLong && processing === 0 && draft.trim().length > 0;

  const save = () => {
    if (!canSave) return;
    onSave(draft.trim(), [...existingIds, ...images.map((i) => i.id)]);
  };

  return (
    <RichComposerField
      editorRef={editorRef}
      editor={{
        value: draft,
        onChange: setDraft,
        ariaLabel: COPY.editCardInput,
        autoFocus: true,
        maxHeight: 520,
        tags: candidates.tags,
        mentionTargets: candidates.mentionNotes,
        excludeMentionId: noteId,
        onSubmit: save,
        onEscape: onCancel,
        onPasteImages: (files) => void addFiles(files),
        className: 'memo-content memo-edit w-full',
      }}
      formatBarClassName="mt-1.5"
      footerClassName="memo-edit-bar"
      actionsClassName="memo-edit-actions"
      onAddFiles={(files) => void addFiles(files)}
      imageDisabled={processing > 0 || total >= MAX_ATTACHMENTS}
      notice={
        error ? (
          <p className="mt-1 text-[12px] text-[var(--danger)]" role="status">
            {error}
          </p>
        ) : null
      }
      leading={
        tooLong ? (
          <span role="alert" className="text-[var(--danger)]">
            {lengthLimitOver(length)}
          </span>
        ) : null
      }
      actions={
        <>
          <span className="memo-edit-count tabular" aria-label={composerCountLabel(length)}>
            {length}
          </span>
          <button type="button" className="btn btn-text btn-sm" onClick={onCancel}>
            {COPY.cancel}
          </button>
          <RichSubmitButton shape="icon" label={COPY.save} onClick={save} disabled={!canSave} className="memo-edit-send" />
        </>
      }
    >
      <EditAttachments
        existingIds={existingIds}
        pending={images}
        processing={processing}
        onRemoveExisting={(id) => setExistingIds((prev) => prev.filter((x) => x !== id))}
        onRemovePending={removeImage}
      />
    </RichComposerField>
  );
}
