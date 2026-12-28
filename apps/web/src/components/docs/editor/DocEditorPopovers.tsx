/** 文档编辑器浮层容器（M88-01 / M153-01）：查找条沿用粘性定位；链接弹层按锚点视口定位由 LinkDialog 自行计算。 */
import { FindBar } from './FindBar.tsx';
import { LinkDialog, type LinkDialogProps } from './LinkDialog.tsx';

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

interface Props {
  find: FindProps | null;
  link: LinkDialogProps | null;
}

export function DocEditorPopovers({ find, link }: Props) {
  return (
    <>
      {find ? (
        <div className="docs-editor-popover docs-find-anchor">
          <FindBar {...find} />
        </div>
      ) : null}
      {link ? <LinkDialog {...link} /> : null}
    </>
  );
}