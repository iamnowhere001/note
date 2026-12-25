/** 阅读态点击进入编辑的判定纯函数（M88-06）：排除交互元素 / 卡片嵌入 / 标题锚点 / 拖选与已有选区。 */

/** 阅读态正文中点击不应触发进入编辑的元素选择器（链接、按钮、卡片引用/嵌入、标题锚点、代码复制等） */
export const EDIT_ENTRY_IGNORE_SELECTOR = [
  'a',
  'button',
  'input',
  'textarea',
  'select',
  'label',
  'summary',
  '[role="button"]',
  '[role="link"]',
  '[contenteditable="true"]',
  '.docs-note-embed',
  '.docs-note-ref',
  '.docs-note-ref-hint',
  '.docs-doc-link',
  '.docs-heading',
  '.docs-code-copy',
  '.docs-image-placeholder',
  '.docs-table-wrap',
].join(',');

export interface EditEntryClickInput {
  editing: boolean;
  button: number;
  /** pointerdown → click 位移超过阈值（拖选） */
  moved: boolean;
  /** 点击目标命中忽略选择器 */
  matchesIgnored: boolean;
  /** pointerdown 时已存在非折叠文本选区 */
  hasSelection?: boolean;
}

export function shouldEnterEditOnClick(input: EditEntryClickInput): boolean {
  if (input.editing) return false;
  if (input.button !== 0) return false;
  if (input.moved) return false;
  if (input.matchesIgnored) return false;
  if (input.hasSelection) return false;
  return true;
}
