/** 文档内快捷键 → 意图（M68-02 / ADR-0052）：纯函数，IME 组合输入期间一律让出。 */

export interface DocsKeyInput {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  /** IME 组合输入中（isComposing 或 keyCode 229） */
  composing?: boolean;
}

export interface DocsKeyScope {
  reading: boolean;
  editing: boolean;
  /** 知识库页（左栏 + 首页/目录）：开放 ⌘J 聚焦库内搜索；文档阅读/编辑页不置位 */
  kbPage?: boolean;
  /** 浮层/菜单/查找条已打开：除 Esc 外不触发文档意图 */
  overlayOpen?: boolean;
}

export type DocsKeyIntent =
  | 'edit'
  | 'finish-edit'
  | 'focus-mode'
  | 'typewriter'
  | 'paragraph-focus'
  | 'find'
  | 'replace'
  | 'link'
  | 'bold'
  | 'italic'
  | 'inline-code'
  | 'align-left'
  | 'align-center'
  | 'align-right'
  | 'align-justify'
  | 'kb-search'
  | 'escape'
  | null;

function isPrimary(e: DocsKeyInput): boolean {
  return e.metaKey || e.ctrlKey;
}

export function resolveDocsKey(e: DocsKeyInput, scope: DocsKeyScope): DocsKeyIntent {
  if (e.composing) return null;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (key === 'Escape') return 'escape';
  if (scope.overlayOpen) return null;
  const primary = isPrimary(e);

  // 专注模式：⌘. 或 Win Ctrl+Shift+Enter（阅读/编辑均可）
  if (primary && !e.altKey && !e.shiftKey && key === '.') return 'focus-mode';
  if (e.ctrlKey && !e.metaKey && e.shiftKey && !e.altKey && key === 'Enter' && !e.metaKey) return 'focus-mode';

  // 库内搜索：⌘J / Ctrl+J（仅知识库页；文档页不接）
  if (scope.kbPage && primary && !e.shiftKey && !e.altKey && key === 'j') return 'kb-search';

  if (scope.reading && !scope.editing) {
    if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && key === 'e') return 'edit';
    return null;
  }
  if (!scope.editing) return null;

  // 打字机：⌃⌘T（Win Alt+Shift+T），仅编辑态
  if ((e.ctrlKey && e.metaKey && !e.altKey && key === 't') || (e.altKey && e.shiftKey && !e.metaKey && !e.ctrlKey && key === 't')) {
    return 'typewriter';
  }
  // 段落聚焦：⌘⇧F / Ctrl+Shift+F，仅编辑态
  if (primary && e.shiftKey && !e.altKey && key === 'f') return 'paragraph-focus';
  // 查找 / 替换
  if (primary && !e.shiftKey && e.altKey && key === 'f') return 'replace';
  if (primary && !e.shiftKey && !e.altKey && key === 'f') return 'find';
  // 链接 / 行内格式
  if (primary && !e.shiftKey && !e.altKey && key === 'k') return 'link';
  if (primary && !e.shiftKey && !e.altKey && key === 'b') return 'bold';
  if (primary && !e.shiftKey && !e.altKey && key === 'i') return 'italic';
  if (primary && !e.shiftKey && !e.altKey && key === 'e') return 'inline-code';
  // 对齐（ADR-0063）：⌘⇧L / E / R / J
  if (primary && e.shiftKey && !e.altKey) {
    if (key === 'l') return 'align-left';
    if (key === 'e') return 'align-center';
    if (key === 'r') return 'align-right';
    if (key === 'j') return 'align-justify';
  }
  // 完成编辑：⌘Enter
  if (primary && !e.shiftKey && !e.altKey && key === 'Enter') return 'finish-edit';
  return null;
}

export function isComposingEvent(e: { nativeEvent?: { isComposing?: boolean; keyCode?: number } }): boolean {
  const native = e.nativeEvent;
  return native?.isComposing === true || native?.keyCode === 229;
}
