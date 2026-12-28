/** 文档选区浮条提示（M109-01）：按平台渲染键帽与 Markdown 语法示例，纯函数可单测。 */
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { renderChord, type ShortcutChord, type ShortcutPlatform } from '../shortcuts/catalog.ts';

export type ToolbarHintId =
  | 'style'
  | 'bold'
  | 'strike'
  | 'italic'
  | 'underline'
  | 'link'
  | 'inline-code'
  | 'color'
  | 'align'
  | 'clear-format';

export interface ToolbarHint {
  label: string;
  /** 当前平台键帽序列；空数组表示该动作没有快捷键 */
  keys: readonly string[];
  /** Markdown 语法示例；null 表示不显示该行 */
  markdown: string | null;
}

interface HintSpec {
  label: string;
  chord?: ShortcutChord;
  markdown?: string;
}

const HINTS: Record<ToolbarHintId, HintSpec> = {
  style: { label: DOCS_COPY.docsToolbarStyleLabel },
  bold: { label: DOCS_COPY.docsBold, chord: { keys: ['mod', 'B'] }, markdown: DOCS_COPY.docsToolbarMdBold },
  strike: { label: DOCS_COPY.docsStrike, chord: { keys: ['mod', 'alt', 'X'] }, markdown: DOCS_COPY.docsToolbarMdStrike },
  italic: { label: DOCS_COPY.docsItalic, chord: { keys: ['mod', 'I'] }, markdown: DOCS_COPY.docsToolbarMdItalic },
  underline: { label: DOCS_COPY.docsUnderline, chord: { keys: ['mod', 'U'] }, markdown: DOCS_COPY.docsToolbarMdUnderline },
  link: { label: DOCS_COPY.docsInsertLink, chord: { keys: ['mod', 'K'] }, markdown: DOCS_COPY.docsToolbarMdLink },
  'inline-code': {
    label: DOCS_COPY.docsInlineCode,
    chord: { keys: ['mod', 'E'] },
    markdown: DOCS_COPY.docsToolbarMdCode,
  },
  color: { label: DOCS_COPY.docsColorButtonLabel },
  align: { label: DOCS_COPY.docsAlignButtonLabel },
  'clear-format': { label: DOCS_COPY.docsClearFormat },
};

/** 取某个选区浮条按钮在当前平台的提示内容 */
export function toolbarHint(id: ToolbarHintId, platform: ShortcutPlatform): ToolbarHint {
  const spec = HINTS[id];
  return {
    label: spec.label,
    keys: spec.chord ? renderChord(spec.chord, platform) : [],
    markdown: spec.markdown ?? null,
  };
}
