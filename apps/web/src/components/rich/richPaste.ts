/** 编辑器粘贴入口：图片优先交给上层附件流程；富文本保住列表与行内格式；其余回退纯文本。 */
import { clipboardHtmlToMarkup } from '../../domain/rich/clipboard.ts';
import { richFragmentFromMarkup } from './richDom.ts';
import { insertNodesAtCaret, plainTextNodes } from './richSelection.ts';

/** 从剪贴板里挑出图片文件（截图工具通常放在 items，部分环境只填 files） */
export function imageFilesFromClipboard(data: DataTransfer): File[] {
  const files: File[] = [];
  for (const item of Array.from(data.items ?? [])) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const file = item.getAsFile();
      if (file) files.push(file);
    }
  }
  if (files.length === 0) {
    for (const file of Array.from(data.files ?? [])) {
      if (file.type.startsWith('image/')) files.push(file);
    }
  }
  return files;
}

/** 把剪贴板内容插入光标处；返回是否有内容写入编辑器 */
export function pasteClipboardContent(
  root: HTMLElement,
  data: DataTransfer,
  onImages?: (files: File[]) => void,
): boolean {
  const imageFiles = imageFilesFromClipboard(data);
  if (imageFiles.length > 0 && onImages) {
    onImages(imageFiles);
    return true;
  }
  // 富文本优先：复制笔记卡片 / 编辑态或外部富文本时保住列表与加粗等结构，纯文本才走字面插入
  const markup = clipboardHtmlToMarkup(data.getData('text/html'));
  if (markup.length > 0) {
    const frag = richFragmentFromMarkup(root.ownerDocument, markup);
    insertNodesAtCaret(root, Array.from(frag.childNodes));
    return true;
  }
  const text = data.getData('text/plain');
  if (!text) return false;
  insertNodesAtCaret(root, plainTextNodes(text));
  return true;
}
