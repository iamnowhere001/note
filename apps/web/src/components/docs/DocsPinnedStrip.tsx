/** 总览「常用」紧凑入口条（P0-1）：图标 + 名称 + 单行描述；hover / 键盘 focus / 触屏显示「…」菜单。 */
import type { LocalKb } from '@note/sync';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { docsKbHash } from '../../app/router.ts';
import { IconEdit, IconPin, IconTrash } from '../icons/Icon.tsx';
import { PresetIcon } from '../ui/PresetIcon.tsx';
import { DocsMenu, type DocsMenuItem } from './DocsMenu.tsx';

interface Props {
  kb: LocalKb;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onAskDelete: () => void;
  onTogglePin: () => void;
  onMove: (delta: -1 | 1) => void;
}

export function KbPinnedItem({ kb, canMoveUp, canMoveDown, onOpen, onEdit, onAskDelete, onTogglePin, onMove }: Props) {
  const items: DocsMenuItem[] = [
    { key: 'pin', label: DOCS_COPY.docsUnpin, icon: <IconPin size={15} />, onSelect: onTogglePin },
    { key: 'edit', label: DOCS_COPY.docsEditInfo, icon: <IconEdit size={15} />, onSelect: onEdit },
    { key: 'up', label: DOCS_COPY.docsMoveUp, disabled: !canMoveUp, onSelect: () => onMove(-1) },
    { key: 'down', label: DOCS_COPY.docsMoveDown, disabled: !canMoveDown, onSelect: () => onMove(1) },
    { key: 'delete', label: DOCS_COPY.docsDelete, icon: <IconTrash size={15} />, danger: true, onSelect: onAskDelete },
  ];
  return (
    <div className="docs-kb-strip-item">
      <a
        href={docsKbHash(kb.id)}
        className="docs-kb-strip-link"
        onClick={(e) => {
          e.preventDefault();
          onOpen();
        }}
      >
        <span className={`docs-kb-strip-icon${kb.icon ? ' has-preset' : ''}`} aria-hidden="true">
          {kb.icon ? <PresetIcon icon={kb.icon} size={24} /> : (kb.title.slice(0, 1) || '·')}
        </span>
        <span className="docs-kb-strip-body">
          <span className="docs-kb-strip-name">{kb.title}</span>
          {kb.description.length > 0 ? <span className="docs-kb-strip-desc">{kb.description}</span> : null}
        </span>
      </a>
      <DocsMenu items={items} label={DOCS_COPY.docsMenuLabel(kb.title)} menuLabel={DOCS_COPY.docsMore} />
    </div>
  );
}