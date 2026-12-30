/** 编辑器浮层组合（M88-03 / M93-01 拆出）：块首胶囊、斜杠菜单与选区工具条挂载点，保持 WysiwygEditor 主组件在行数预算内。 */
import type { RefObject } from 'react';
import type { EditorView } from '@milkdown/kit/prose/view';
import type { SlashItem, SlashKind } from '../../../design/docsSlashItems.ts';
import type { RefPickerKind } from '../../../domain/docs/refPicker.ts';
import type { BlockAlign } from '../../../domain/docs/blockAlign.ts';
import type { InlineFormat, ToolbarBlock, ToolbarState } from '../../../domain/docs/toolbar.ts';
import { LinkBubble } from './LinkBubble.tsx';
import type { LinkBubbleInfo } from './linkBubble.ts';
import { BlockHandle, type BlockHandleHandle } from './BlockHandle.tsx';
import { SelectionToolbar } from './EditorOverlays.tsx';
import { SlashMenu } from './SlashMenu.tsx';
import { usePolishLayer } from '../ai/usePolishLayer.tsx';
import type { SlashState } from './useSlashMenu.ts';

type InlineMarks = Pick<
  ToolbarState,
  'align' | 'bold' | 'italic' | 'strike' | 'inlineCode' | 'underline' | 'textColor' | 'textBg'
>;

interface Props {
  view: EditorView | null;
  title: string;
  blockHandleRef: RefObject<BlockHandleHandle | null>;
  serializeBlock: (index: number) => string;
  onRequestImage: () => void;
  onRequestPicker: (kind: RefPickerKind) => void;
  onOverlayChange: (open: boolean) => void;
  slash: SlashState | null;
  slashItems: readonly SlashItem[];
  onSlashPick: (kind: SlashKind) => void;
  bar: { x: number; y: number } | null;
  block: ToolbarBlock;
  marks: InlineMarks;
  onBlock: (kind: ToolbarBlock) => void;
  onFormat: (kind: InlineFormat) => void;
  onAlign: (align: BlockAlign) => void;
  onLink: () => void;
  linkBubble: LinkBubbleInfo | null;
  linkCanOpen: boolean;
  onLinkEdit: () => void;
  onLinkRemove: () => void;
  onLinkOpen: () => void;
  onTextColor: (color: string | null) => void;
  onTextBg: (color: string | null) => void;
  onRestoreColors: () => void;
  onClearFormat: () => void;
  onAskAi?: () => void;
  onExtractCard?: (text: string) => void;
  onStyleMenuChange: (open: boolean) => void;
  styleCloseRef: RefObject<(() => void) | null>;
}

export function WysiwygOverlays({
  view,
  title,
  blockHandleRef,
  serializeBlock,
  onRequestImage,
  onRequestPicker,
  onOverlayChange,
  slash,
  slashItems,
  onSlashPick,
  bar,
  block,
  marks,
  onBlock,
  onFormat,
  onAlign,
  onLink,
  linkBubble,
  linkCanOpen,
  onLinkEdit,
  onLinkRemove,
  onLinkOpen,
  onTextColor,
  onTextBg,
  onRestoreColors,
  onClearFormat,
  onAskAi,
  onExtractCard,
  onStyleMenuChange,
  styleCloseRef,
}: Props) {
  const polish = usePolishLayer(view, title);
  const extractSelection = (): void => {
    if (!onExtractCard || !view) return;
    const { from, to } = view.state.selection;
    const text = view.state.doc.textBetween(from, to, '\n', '\n').trim();
    if (text.length > 0) onExtractCard(text);
  };
  return (
    <>
      <BlockHandle
        ref={blockHandleRef}
        view={view}
        serializeBlock={serializeBlock}
        onRequestImage={onRequestImage}
        onRequestPicker={onRequestPicker}
        onExtractCard={onExtractCard}
        onOverlayChange={onOverlayChange}
      />
      {slash ? <SlashMenu active={slash.active} x={slash.x} y={slash.y} items={slashItems} onPick={onSlashPick} /> : null}
      {bar ? (
        <SelectionToolbar
          x={bar.x}
          y={bar.y}
          block={block}
          marks={marks}
          onBlock={onBlock}
          onFormat={onFormat}
          onAlign={onAlign}
          onLink={onLink}
          onTextColor={onTextColor}
          onTextBg={onTextBg}
          onRestoreColors={onRestoreColors}
          onClearFormat={onClearFormat}
          onAskAi={onAskAi}
          onExtractCard={onExtractCard ? extractSelection : undefined}
          onPolishAi={polish.onPick}
          onStyleMenuChange={onStyleMenuChange}
          styleCloseRef={styleCloseRef}
        />
      ) : null}
      {linkBubble ? (
        <LinkBubble
          x={linkBubble.x}
          y={linkBubble.y}
          href={linkBubble.href}
          canOpen={linkCanOpen}
          onEdit={onLinkEdit}
          onRemove={onLinkRemove}
          onOpen={onLinkOpen}
        />
      ) : null}
      {polish.node}
    </>
  );
}