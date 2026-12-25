/** 编辑器浮层组合（M88-03 拆出）：块首手柄、斜杠菜单与选区工具条挂载点，保持 WysiwygEditor 主组件在行数预算内。 */
import type { RefObject } from 'react';
import type { EditorView } from '@milkdown/kit/prose/view';
import type { SlashItem, SlashKind } from '../../../design/docsSlashItems.ts';
import type { RefPickerKind } from '../../../domain/docs/refPicker.ts';
import type { InlineFormat, ToolbarBlock } from '../../../domain/docs/toolbar.ts';
import type { BlockCommandKind } from './blockCommands.ts';
import { BlockHandle, type BlockHandleHandle } from './BlockHandle.tsx';
import { SelectionToolbar, SlashMenu } from './EditorOverlays.tsx';
import type { SlashState } from './useSlashMenu.ts';

interface Props {
  view: EditorView | null;
  blockHandleRef: RefObject<BlockHandleHandle | null>;
  onRequestImage: () => void;
  onRequestPicker: (kind: RefPickerKind) => void;
  onOverlayChange: (open: boolean) => void;
  slash: SlashState | null;
  slashItems: readonly SlashItem[];
  onSlashPick: (kind: SlashKind) => void;
  bar: { x: number; y: number } | null;
  block: ToolbarBlock;
  onBlock: (kind: BlockCommandKind) => void;
  onFormat: (kind: InlineFormat) => void;
  onLink: () => void;
  onStyleMenuChange: (open: boolean) => void;
  styleCloseRef: RefObject<(() => void) | null>;
}

export function WysiwygOverlays({
  view,
  blockHandleRef,
  onRequestImage,
  onRequestPicker,
  onOverlayChange,
  slash,
  slashItems,
  onSlashPick,
  bar,
  block,
  onBlock,
  onFormat,
  onLink,
  onStyleMenuChange,
  styleCloseRef,
}: Props) {
  return (
    <>
      <BlockHandle
        ref={blockHandleRef}
        view={view}
        onRequestImage={onRequestImage}
        onRequestPicker={onRequestPicker}
        onOverlayChange={onOverlayChange}
      />
      {slash ? <SlashMenu active={slash.active} x={slash.x} y={slash.y} items={slashItems} onPick={onSlashPick} /> : null}
      {bar ? (
        <SelectionToolbar
          x={bar.x}
          y={bar.y}
          block={block}
          onBlock={onBlock}
          onFormat={onFormat}
          onLink={onLink}
          onStyleMenuChange={onStyleMenuChange}
          styleCloseRef={styleCloseRef}
        />
      ) : null}
    </>
  );
}
