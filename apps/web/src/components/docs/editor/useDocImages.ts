/** 文档编辑器图片接线（M68-03）：粘贴/拖拽/选文件 → 限额规划 → 本地图片处理 → 插入 attachment: → 后台上传；失败可重试。 */
import { useCallback, useRef, useState } from 'react';
import { uuidv7 } from '@note/core';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { attachmentImageMarkdown, dataImageToFile, extractAttachmentIds, extractDataImages, planImageBatch, type RejectReason } from '../../../domain/docs/assets.ts';
import { flushAttachments } from '../../../store/attachments.ts';
import { decidePaste, isFormFieldTarget, pasteNoticeLines } from './pasteController.ts';

export interface ImageFailure {
  key: string;
  file: File;
  name: string;
}

interface Params {
  contentRef: { current: string };
  mode: 'wysiwyg' | 'source';
  insertMarkdown: (markdown: string) => void;
}

function rejectLine(name: string, reason: RejectReason): string {
  if (reason === 'too_large') return DOCS_COPY.docsImageTooLarge(name);
  if (reason === 'not_image') return DOCS_COPY.docsImageUnsupported(name);
  if (reason === 'too_many') return DOCS_COPY.docsImageBatchLimit(20);
  if (reason === 'attachment_limit') return DOCS_COPY.docsImageAttachLimit(30);
  return DOCS_COPY.docsImageTotalTooLarge;
}

export function useDocImages({ contentRef, mode, insertMarkdown }: Params) {
  const [notice, setNotice] = useState('');
  const [processing, setProcessing] = useState(0);
  const [failures, setFailures] = useState<ImageFailure[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const insertRef = useRef(insertMarkdown);
  insertRef.current = insertMarkdown;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const processFiles = useCallback(async (files: File[]) => {
    if (files.length === 0) return;
    let existing = extractAttachmentIds(contentRef.current).length;
    const plan = planImageBatch(files, existing);
    setNotice(plan.rejected.map((r) => rejectLine(r.file.name, r.reason)).join(' '));
    if (plan.accepted.length === 0) return;
    setProcessing((c) => c + plan.accepted.length);
    for (const file of plan.accepted) {
      try {
        const { processImageFile } = await import('../../../domain/transfer/image-process.ts');
        const processed = await processImageFile(file);
        const alt = file.name.replace(/\.[^.]+$/, '');
        insertRef.current(`${attachmentImageMarkdown(processed.record.id, alt)}\n`);
        existing += 1;
        void flushAttachments();
      } catch {
        setFailures((prev) => [...prev, { key: uuidv7(), file, name: file.name }]);
      } finally {
        setProcessing((c) => Math.max(0, c - 1));
      }
    }
  }, [contentRef]);

  const handlePaste = useCallback((e: ClipboardEvent) => {
    if (isFormFieldTarget(e.target)) return;
    const dt = e.clipboardData;
    if (!dt) return;
    const files = Array.from(dt.files ?? []).filter((f) => f.type.startsWith('image/'));
    if (files.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      void processFiles(files);
      return;
    }
    if (modeRef.current !== 'wysiwyg') return;
    const html = dt.getData('text/html');
    const text = dt.getData('text/plain');
    if (!html) return;
    e.preventDefault();
    e.stopPropagation();
    const { images, rest } = extractDataImages(html);
    const decision = decidePaste({ html: rest, text, forcePlain: false });
    const markdown = decision.text.length > 0 ? decision.text : text;
    if (markdown.length > 0) insertRef.current(markdown);
    const lines = pasteNoticeLines(decision.notices, decision.droppedImages);
    if (lines.length > 0) setNotice(lines.join(' '));
    if (images.length > 0) void processFiles(images.map(dataImageToFile));
  }, [processFiles]);

  const handleDrop = useCallback((e: DragEvent) => {
    if (isFormFieldTarget(e.target)) return;
    const files = Array.from(e.dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;
    e.preventDefault();
    e.stopPropagation();
    void processFiles(files);
  }, [processFiles]);

  const retry = useCallback((key: string) => {
    const item = failures.find((f) => f.key === key);
    if (!item) return;
    setFailures((prev) => prev.filter((f) => f.key !== key));
    void processFiles([item.file]);
  }, [failures, processFiles]);

  const pickFiles = useCallback((list: FileList | null) => {
    if (!list || list.length === 0) return;
    void processFiles(Array.from(list));
  }, [processFiles]);

  const openPicker = useCallback(() => inputRef.current?.click(), []);

  return { notice, processing, failures, retry, pickFiles, openPicker, inputRef, handlePaste, handleDrop };
}
