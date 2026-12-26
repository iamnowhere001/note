/** 文档 / 知识库 Markdown 导出落地：桌面端经 save_backup 落盘并在访达显示，Web 端直接下载（离线可用）。 */
import type { LocalDoc, LocalKb } from '@note/sync';
import { exportedTo } from '../design/copy.ts';
import { DOCS_COPY } from '../design/docsCopy.ts';
import { buildKbExportZip, docExportFileName, renderDocMarkdown } from '../domain/docs/export.ts';
import { downloadBytes } from '../domain/transfer/download.ts';
import { isTauri, tauriInvoke } from './tauri.ts';
import { revealActionLabel } from './desktop.ts';

type ShowToast = (message: string, actionLabel?: string, action?: () => void) => void;

function saveExport(bytes: Uint8Array, filename: string, mime: string, doneMessage: string, showToast: ShowToast): void {
  if (isTauri()) {
    void tauriInvoke<string>('save_backup', { filename, bytes: Array.from(bytes) })
      .then((path) => {
        showToast(exportedTo(path), revealActionLabel(), () => {
          void tauriInvoke('reveal_in_finder', { path }).catch(() => showToast(DOCS_COPY.docsExportFailed));
        });
      })
      .catch(() => showToast(DOCS_COPY.docsExportFailed));
    return;
  }
  downloadBytes(bytes, filename, mime);
  showToast(doneMessage);
}

/** 单篇文档导出为 `<标题>.md` */
export function exportDocMarkdown(doc: LocalDoc, showToast: ShowToast): void {
  try {
    const filename = docExportFileName(doc.title);
    const bytes = new TextEncoder().encode(renderDocMarkdown(doc));
    saveExport(bytes, filename, 'text/markdown;charset=utf-8', DOCS_COPY.docsDocExported(filename), showToast);
  } catch {
    showToast(DOCS_COPY.docsExportFailed);
  }
}

/** 知识库选中文档导出为 ZIP（一篇文档一个 `.md`） */
export function exportKbDocsZip(
  kb: Pick<LocalKb, 'id' | 'title'>,
  docs: readonly LocalDoc[],
  selectedIds: ReadonlySet<string>,
  showToast: ShowToast,
): void {
  try {
    const out = buildKbExportZip(kb, docs, selectedIds, Date.now());
    if (out.count === 0) return;
    saveExport(out.bytes, out.filename, 'application/zip', DOCS_COPY.docsKbExportDone(out.count), showToast);
  } catch {
    showToast(DOCS_COPY.docsExportFailed);
  }
}