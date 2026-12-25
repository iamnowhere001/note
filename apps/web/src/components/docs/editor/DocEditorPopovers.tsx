/** 文档编辑器浮层容器（M88-01）：查找条与链接弹层共用粘性定位，长文滚动后依然停在视口内。 */
import { FindBar } from './FindBar.tsx';
import { LinkDialog } from './LinkDialog.tsx';

interface FindProps {
  replaceOpen: boolean;
  query: string;
  replacement: string;
  total: number;
  index: number;
  titleHit: boolean;
  message: string;
  onChangeQuery: (v: string) => void;
  onChangeReplacement: (v: string) => void;
  onPrev: () => void;
  onNext: () => void;
  onReplaceOne: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
  onToggleReplace: () => void;
}

interface LinkProps {
  initialHref: string;
  onApply: (href: string) => void;
  onRemove: () => void;
  onClose: (refocus?: boolean) => void;
}

interface Props {
  find: FindProps | null;
  link: LinkProps | null;
}

export function DocEditorPopovers({ find, link }: Props) {
  return (
    <>
      {find ? (
        <div className="docs-editor-popover docs-find-anchor">
          <FindBar {...find} />
        </div>
      ) : null}
      {link ? (
        <div className="docs-editor-popover docs-link-anchor">
          <LinkDialog {...link} />
        </div>
      ) : null}
    </>
  );
}