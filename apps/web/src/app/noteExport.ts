/** Markdown 导出落地：桌面端走系统保存对话框并在访达显示，Web 端直接下载（标签页与全部笔记菜单共用）。 */
import type { LocalNote } from '@note/sync';
import { COPY, exportedTo, tagExported } from '../design/copy.ts';
import { renderNotesMarkdown } from '../domain/tags/tagExport.ts';
import { downloadBytes } from '../domain/transfer/download.ts';
import { isTauri, tauriInvoke } from './tauri.ts';
import { revealActionLabel } from './desktop.ts';

type ShowToast = (message: string, actionLabel?: string, action?: () => void) => void;

export function exportNotesMarkdown(notes: LocalNote[], heading: string, filename: string, showToast: ShowToast): void {
  try {
    const result = renderNotesMarkdown(notes, heading, { filename, now: Date.now() });
    if (result.count === 0) return;
    const bytes = new TextEncoder().encode(result.markdown);
    if (isTauri()) {
      void tauriInvoke<string>('save_backup', { filename: result.filename, bytes: Array.from(bytes) })
        .then((path) => {
          showToast(exportedTo(path), revealActionLabel(), () => {
            void tauriInvoke('reveal_in_finder', { path }).catch(() => showToast(COPY.tagExportFailed));
          });
        })
        .catch(() => showToast(COPY.tagExportFailed));
    } else {
      downloadBytes(bytes, result.filename, 'text/markdown;charset=utf-8');
      showToast(tagExported(result.filename));
    }
  } catch {
    showToast(COPY.tagExportFailed);
  }
}