/** 读剪贴板：仅 Clipboard API 可用且被允许时返回文本，否则返回 null（由调用方给出手动粘贴提示） */
export async function readClipboardText(): Promise<string | null> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
      const text = await navigator.clipboard.readText();
      return typeof text === 'string' ? text : null;
    }
  } catch {
    // 权限被拒或非安全上下文：安静回退
  }
  return null;
}

/** 写剪贴板：优先 Clipboard API，非安全上下文或权限被拒时退回隐藏 textarea + execCommand；成功返回 true。 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 继续走 execCommand 回退
  }
  if (typeof document === 'undefined') return false;
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
  }
}
