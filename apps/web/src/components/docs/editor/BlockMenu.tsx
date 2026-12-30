/** 块菜单（M93-01）：块首胶囊弹出的完整块菜单——类型网格、缩进子菜单、剪切 / 复制 / 删除、在下方添加子菜单与上移 / 下移。 */
import { forwardRef, useImperativeHandle, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { EditorView } from '@milkdown/kit/prose/view';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import { SLASH_ITEMS, type SlashKind } from '../../../design/docsSlashItems.ts';
import { BLOCK_GRID_ROWS } from '../../../domain/docs/blockPalette.ts';
import { topBlockInfo, type TopBlockDocLike } from '../../../domain/docs/blockKind.ts';
import type { RefPickerKind } from '../../../domain/docs/refPicker.ts';
import type { ToolbarBlock } from '../../../domain/docs/toolbar.ts';
import { IconChevron } from '../../icons/Icon.tsx';
import { MenuPortal, MenuSeparator, MenuSubTrigger } from '../../ui/Menu.tsx';
import { useMenuPopover } from '../../ui/useMenuPopover.ts';
import { BlockTypeGlyph } from './BlockTypeGlyph.tsx';
import { IconCopy, IconCut, IconIndent, IconOutdent, IconPlus, IconTrash } from './EditorIcons.tsx';
import { indentBlockAt, turnBlockAt } from './blockTurnInto.ts';
import { deleteBlock, insertBlockBelow, moveBlock } from './blockTransactions.ts';
import { buildDocCopyPayload, writeDocClipboard } from '../clipboard.ts';
import { applySlashKind, isPickerKind } from './insertCommands.ts';

export interface BlockMenuHandle {
  toggle(): void;
  close(returnFocus?: boolean): void;
  isOpen(): boolean;
}

interface Props {
  view: EditorView | null;
  index: number;
  triggerRef: RefObject<HTMLButtonElement | null>;
  /** 把第 index 个顶层块序列化为 Markdown（由 WysiwygEditor 提供，走 Milkdown serializer） */
  serializeBlock: (index: number) => string;
  onRequestImage?: () => void;
  onRequestPicker?: (kind: RefPickerKind) => void;
  /** 摘成卡片（M172-01）：把当前块纯文本交给文档页生成卡片 */
  onExtractCard?: (text: string) => void;
  /** 菜单开合上报：计入编辑器 overlay 状态（Esc 只关菜单不退出编辑） */
  onOpenChange: (open: boolean) => void;
  /** 菜单操作后更新块柄高亮：null 表示当前块已删除或不存在 */
  onAfterAction: (nextIndex: number | null) => void;
}

type SubId = 'indent' | 'below';
const ROOT_WIDTH = 268;
const ROOT_HEIGHT = 344;
const SUB_WIDTH = 188;

const EMPTY_INFO = { kind: 'other' as const, canTurn: false, isList: false };

export const BlockMenu = forwardRef<BlockMenuHandle, Props>(function BlockMenu(
  { view, index, triggerRef, serializeBlock, onRequestImage, onRequestPicker, onExtractCard, onOpenChange, onAfterAction },
  ref,
) {
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const cbRef = useRef({ onOpenChange, triggerRef });
  cbRef.current = { onOpenChange, triggerRef };

  const setOpenState = (next: boolean) => {
    if (openRef.current === next) return;
    openRef.current = next;
    setOpen(next);
    cbRef.current.onOpenChange(next);
  };
  const close = (returnFocus = false) => {
    if (!openRef.current) return;
    setOpenState(false);
    if (returnFocus) cbRef.current.triggerRef.current?.focus();
  };
  useImperativeHandle(ref, () => ({
    toggle: () => setOpenState(!openRef.current),
    close,
    isOpen: () => openRef.current,
  }), []);

  const pop = useMenuPopover<SubId>({
    open,
    onClose: close,
    triggerRef,
    menuRef,
    anchor: { width: ROOT_WIDTH, height: ROOT_HEIGHT, align: 'start', gap: 3, offsetX: -4 },
    submenu: { width: SUB_WIDTH, compactWidth: 560 },
    dismiss: true,
  });

  const info = view ? topBlockInfo(view.state.doc as unknown as TopBlockDocLike, index) : EMPTY_INFO;
  const currentKind = info.kind;

  const runTurn = (kind: ToolbarBlock) => {
    close();
    if (!view) return;
    turnBlockAt(view, index, kind);
    onAfterAction(index);
  };
  const runIndent = (dir: 'in' | 'out') => {
    close();
    if (!view) return;
    indentBlockAt(view, index, dir);
    onAfterAction(index);
  };
  const runCopy = (cut: boolean) => {
    close();
    if (!view) return;
    const markdown = serializeBlock(index);
    if (markdown.trim().length === 0) {
      view.focus();
      return;
    }
    const payload = buildDocCopyPayload(markdown);
    void writeDocClipboard(payload).then((ok) => {
      if (!cut) {
        view.focus();
        return;
      }
      if (!ok || view.state.doc.childCount === 0) return;
      const target = Math.min(index, view.state.doc.childCount - 1);
      if (deleteBlock(view, target)) onAfterAction(null);
    });
  };
  const runExtractCard = () => {
    close();
    if (!view || !onExtractCard || index >= view.state.doc.childCount) return;
    const node = view.state.doc.child(index);
    const text = node.textBetween(0, node.content.size, '\n', '\n').trim();
    if (text.length === 0) {
      view.focus();
      return;
    }
    onExtractCard(text);
  };
  const runDelete = () => {
    close();
    if (!view || view.state.doc.childCount === 0) return;
    if (deleteBlock(view, Math.min(index, view.state.doc.childCount - 1))) onAfterAction(null);
  };
  const runMove = (dir: 'up' | 'down') => {
    close();
    if (!view) return;
    const moved = moveBlock(view, index, dir === 'up' ? index - 1 : index + 2);
    onAfterAction(moved);
  };
  const runInsertBelow = (kind: SlashKind) => {
    close();
    if (!view) return;
    if (!insertBlockBelow(view, index)) return;
    applySlashKind(kind, { requestImage: onRequestImage, requestPicker: onRequestPicker });
    if (kind !== 'image' && !isPickerKind(kind)) view.focus();
    onAfterAction(index + 1);
  };

  let submenu: ReactNode = null;
  if (pop.sub !== null && (pop.compact || pop.subPos !== null)) {
    // 窄屏内联子菜单按主菜单剩余视口高度限高，内部滚动，避免整条菜单超出屏幕
    const inlineMax = pop.pos ? Math.max(140, Math.min(320, window.innerHeight - pop.pos.top - ROOT_HEIGHT - 20)) : 320;
    const style = pop.compact
      ? { maxHeight: inlineMax }
      : pop.subPos
        ? { left: pop.subPos.left, top: pop.subPos.top, width: SUB_WIDTH }
        : undefined;
    const panelClass = `docs-block-menu docs-block-submenu${pop.compact ? ' is-inline' : ''}`;
    submenu =
      pop.sub === 'indent' ? (
        <div role="menu" aria-label={DOCS_COPY.docsBlockIndentMenu} data-submenu="indent" className={panelClass} style={style}>
          <MenuAction label={DOCS_COPY.docsIndent} icon={<IconIndent />} disabled={!info.isList} onClick={() => runIndent('in')} />
          <MenuAction label={DOCS_COPY.docsOutdent} icon={<IconOutdent />} disabled={!info.isList} onClick={() => runIndent('out')} />
        </div>
      ) : (
        <div role="menu" aria-label={DOCS_COPY.docsBlockInsertBelow} data-submenu="below" className={panelClass} style={style}>
          {SLASH_ITEMS.map((item) => (
            <button key={item.kind} type="button" role="menuitem" className="docs-block-menu-item" onClick={() => runInsertBelow(item.kind)}>
              {item.label}
            </button>
          ))}
        </div>
      );
  }

  return (
    <MenuPortal
      open={open}
      pos={pop.pos}
      menuRef={menuRef}
      onKeyDown={pop.onKeyDown}
      ariaLabel={DOCS_COPY.docsBlockMenuLabel}
      width={ROOT_WIDTH}
      panelClassName="docs-block-menu"
      wrapper={{ className: 'docs-block-menu-wrap', positioned: true }}
      submenu={submenu}
    >
      <>
        {BLOCK_GRID_ROWS.map((row, rowIndex) => (
          <div
            key={rowIndex}
            className="docs-block-grid-row"
            style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}
          >
            {row.map((item) => {
              const checked = currentKind === item.kind;
              return (
                <button
                  key={item.kind}
                  type="button"
                  role="menuitemradio"
                  aria-checked={checked}
                  aria-label={item.label}
                  title={item.label}
                  disabled={!info.canTurn}
                  className={`docs-block-type${checked ? ' is-checked' : ''}`}
                  onClick={() => runTurn(item.kind)}
                >
                  <BlockTypeGlyph block={item.kind} size={18} />
                </button>
              );
            })}
          </div>
        ))}
        <MenuSeparator className="docs-block-sep" />
        <MenuSubTrigger
          id="indent"
          expanded={pop.sub === 'indent'}
          disabled={!info.isList}
          onActivate={(el) => pop.toggleSub('indent', el)}
          onHover={(el) => pop.hoverSub('indent', el)}
          className="docs-block-menu-item docs-block-subtrigger"
          icon={<span className="docs-block-menu-icon" aria-hidden="true"><IconIndent /></span>}
        >
          {DOCS_COPY.docsBlockIndentMenu}
        </MenuSubTrigger>
        <MenuSeparator className="docs-block-sep" />
        <div className="docs-block-actions">
          <MenuAction label={DOCS_COPY.docsBlockCut} icon={<IconCut />} onClick={() => runCopy(true)} />
          <MenuAction label={DOCS_COPY.docsBlockCopy} icon={<IconCopy />} onClick={() => runCopy(false)} />
          {onExtractCard ? <MenuAction label={DOCS_COPY.docsExtractCard} onClick={runExtractCard} /> : null}
          <MenuAction label={DOCS_COPY.docsDelete} icon={<IconTrash />} danger onClick={runDelete} />
        </div>
        <MenuSeparator className="docs-block-sep" />
        <MenuSubTrigger
          id="below"
          expanded={pop.sub === 'below'}
          onActivate={(el) => pop.toggleSub('below', el)}
          onHover={(el) => pop.hoverSub('below', el)}
          className="docs-block-menu-item docs-block-subtrigger"
          icon={<span className="docs-block-menu-icon" aria-hidden="true"><IconPlus /></span>}
        >
          {DOCS_COPY.docsBlockInsertBelow}
        </MenuSubTrigger>
        <MenuSeparator className="docs-block-sep" />
        <div className="docs-block-actions">
          <MenuAction
            label={DOCS_COPY.docsBlockMoveUp}
            icon={<IconChevron size={12} />}
            iconRotate="up"
            disabled={index <= 0}
            onClick={() => runMove('up')}
          />
          <MenuAction
            label={DOCS_COPY.docsBlockMoveDown}
            icon={<IconChevron size={12} />}
            iconRotate="down"
            disabled={index >= (view?.state.doc.childCount ?? 1) - 1}
            onClick={() => runMove('down')}
          />
        </div>
      </>
    </MenuPortal>
  );
});

interface MenuActionProps {
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  iconRotate?: 'up' | 'down';
  onClick: () => void;
}

function MenuAction({ label, icon, danger, disabled, iconRotate, onClick }: MenuActionProps) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      className={`docs-block-action${danger ? ' is-danger' : ''}`}
      onClick={onClick}
    >
      {icon ? (
        <span className={`docs-block-menu-icon${iconRotate ? ` is-rot-${iconRotate}` : ''}`} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span className="docs-block-action-label">{label}</span>
    </button>
  );
}