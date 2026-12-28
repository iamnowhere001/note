/** 编辑器全局键盘（捕获阶段，M68-02/M68-04 拆出）：编辑态拦截文档快捷键，Esc 按浮层→专注→退出编辑的顺序处理。 */
import { useEffect, useRef } from 'react';
import { resolveDocsKey } from '../../../domain/docs/keys.ts';
import type { BlockAlign } from '../../../domain/docs/blockAlign.ts';
import type { InlineFormat } from './WysiwygEditor.tsx';

export interface EditorKeydownParams {
  mode: 'wysiwyg' | 'source';
  overlayOpen: boolean;
  findOpen: boolean;
  linkOpen: boolean;
  slashOpen: boolean;
  pickerOpen?: boolean;
  closePicker?: () => void;
  focusMode: boolean;
  closeFind: () => void;
  closeLink: () => void;
  closeSlash: () => void;
  finish: () => void;
  openFind: (withReplace: boolean) => void;
  openLink: () => void;
  format: (intent: InlineFormat) => void;
  align: (align: BlockAlign) => void;
  toggleFocus: () => void;
  toggleTypewriter: () => void;
  toggleParagraphFocus: () => void;
}

export function useEditorKeydown(params: EditorKeydownParams): void {
  const latest = useRef(params);
  latest.current = params;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const p = latest.current;
      const target = e.target as HTMLElement | null;
      const intent = resolveDocsKey(
        {
          key: e.key,
          metaKey: e.metaKey,
          ctrlKey: e.ctrlKey,
          shiftKey: e.shiftKey,
          altKey: e.altKey,
          composing: e.isComposing || e.keyCode === 229,
        },
        { reading: false, editing: true, overlayOpen: p.overlayOpen },
      );
      if (!intent) return;
      // 选区润色浮层（M104-08）打开时：Esc / ⌘↵ 交给浮层自己处理，不退出编辑、不触发其它快捷键
      if (document.querySelector('.doc-polish-panel')) {
        if (intent === 'escape' || intent === 'finish-edit') {
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }
      if (intent === 'focus-mode' || intent === 'typewriter' || intent === 'paragraph-focus') {
        e.preventDefault();
        e.stopPropagation();
        if (intent === 'focus-mode') p.toggleFocus();
        else if (intent === 'typewriter') p.toggleTypewriter();
        else p.toggleParagraphFocus();
        return;
      }
      if (intent === 'escape') {
        if (p.pickerOpen) {
          p.closePicker?.();
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (p.findOpen) {
          p.closeFind();
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (p.linkOpen) {
          p.closeLink();
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (p.slashOpen) {
          p.closeSlash();
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (target?.closest('.docs-source-editor') && document.querySelector('.cm-search')) return;
        e.preventDefault();
        e.stopPropagation();
        if (p.focusMode) p.toggleFocus();
        else p.finish();
        return;
      }
      if (intent === 'finish-edit') {
        e.preventDefault();
        e.stopPropagation();
        p.finish();
        return;
      }
      if (intent === 'find' || intent === 'replace') {
        e.preventDefault();
        e.stopPropagation();
        p.openFind(intent === 'replace');
        return;
      }
      if (intent === 'link') {
        e.preventDefault();
        e.stopPropagation();
        if (p.mode === 'wysiwyg') p.openLink();
        return;
      }
      if (intent === 'bold' || intent === 'italic' || intent === 'inline-code') {
        if (p.mode !== 'wysiwyg') return;
        e.preventDefault();
        e.stopPropagation();
        p.format(intent);
        return;
      }
      if (intent === 'align-left' || intent === 'align-center' || intent === 'align-right' || intent === 'align-justify') {
        if (p.mode !== 'wysiwyg') return;
        e.preventDefault();
        e.stopPropagation();
        p.align(intent === 'align-left' ? 'left' : intent === 'align-center' ? 'center' : intent === 'align-right' ? 'right' : 'justify');
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}
