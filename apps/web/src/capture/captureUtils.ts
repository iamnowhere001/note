/** 快捷小窗纯判定：剪贴板预填与可发送条件（可单测，不依赖 DOM/Tauri）。 */

/** 仅当输入为空、剪贴板有文本且与上次预填不同时才预填 */
export function shouldPrefillClipboard(value: string, clipboardText: string, lastApplied: string): boolean {
  const clip = clipboardText.trim();
  return value.trim().length === 0 && clip.length > 0 && clip !== lastApplied;
}

/** 图片仍在处理时不可发送；纯文本或纯图片都可发送 */
export function canSubmitCapture(text: string, imageCount: number, processing: number): boolean {
  if (processing > 0) return false;
  return text.trim().length > 0 || imageCount > 0;
}
