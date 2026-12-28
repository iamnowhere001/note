/** 链接浮条（M153-01）：光标落进链接时浮在链接上方，地址省略 + 编辑链接 / 取消链接 / 打开链接。 */
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import type { ToolbarHint } from '../../../domain/docs/toolbarHints.ts';
import { IconOpenLink, IconPencil, IconUnlink } from './EditorIcons.tsx';
import { ToolbarTip } from './ToolbarTip.tsx';

interface Props {
  x: number;
  y: number;
  href: string;
  canOpen: boolean;
  onEdit: () => void;
  onRemove: () => void;
  onOpen: () => void;
}

function tip(label: string): ToolbarHint {
  return { label, keys: [], markdown: null };
}

export function LinkBubble({ x, y, href, canOpen, onEdit, onRemove, onOpen }: Props) {
  return (
    <div
      className="docs-link-bubble"
      role="toolbar"
      aria-label={DOCS_COPY.docsLinkBubbleLabel}
      style={{ left: x, top: y - 8 }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <span className="docs-link-bubble-url" title={href}>
        {href}
      </span>
      <ToolbarTip hint={tip(DOCS_COPY.docsLinkEdit)}>
        <button type="button" className="docs-link-bubble-btn" aria-label={DOCS_COPY.docsLinkEdit} onClick={onEdit}>
          <IconPencil />
        </button>
      </ToolbarTip>
      <ToolbarTip hint={tip(DOCS_COPY.docsLinkRemove)}>
        <button type="button" className="docs-link-bubble-btn" aria-label={DOCS_COPY.docsLinkRemove} onClick={onRemove}>
          <IconUnlink />
        </button>
      </ToolbarTip>
      {canOpen ? (
        <>
          <span className="docs-link-bubble-sep" aria-hidden="true" />
          <ToolbarTip hint={tip(DOCS_COPY.docsLinkOpen)} align="end">
            <button type="button" className="docs-link-bubble-btn" aria-label={DOCS_COPY.docsLinkOpen} onClick={onOpen}>
              <IconOpenLink />
            </button>
          </ToolbarTip>
        </>
      ) : null}
    </div>
  );
}