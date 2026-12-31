/** 块类型图标（M93-01）：文本类用 T / H1–H5 字形，列表 / 代码块 / 引用用与工具条一致的线性图标；纯装饰，可访问名称由外层按钮提供。 */
import type { ComponentType } from 'react';
import type { IconProps } from '../../icons/base.ts';
import type { TopBlockKind } from '../../../domain/docs/blockKind.ts';
import { IconBulletList, IconCodeBlock, IconOrderedList, IconQuote, IconTaskList } from './EditorIcons.tsx';

const TEXT_GLYPH: Partial<Record<TopBlockKind, string>> = {
  paragraph: 'T',
  h1: 'H1',
  h2: 'H2',
  h3: 'H3',
  h4: 'H4',
  h5: 'H5',
  other: 'T',
};

const ICONS: Partial<Record<TopBlockKind, ComponentType<IconProps>>> = {
  bullet: IconBulletList,
  ordered: IconOrderedList,
  task: IconTaskList,
  code: IconCodeBlock,
  quote: IconQuote,
};

interface Props {
  block: TopBlockKind;
  size?: number;
}

export function BlockTypeGlyph({ block, size = 16 }: Props) {
  const text = TEXT_GLYPH[block];
  if (text !== undefined) {
    const fontSize = block === 'paragraph' || block === 'other' ? Math.round(size * 0.95) : Math.round(size * 0.62);
    return (
      <span className={`docs-type-glyph${block === 'paragraph' || block === 'other' ? ' is-text' : ''}`} style={{ fontSize }} aria-hidden="true">
        {text}
      </span>
    );
  }
  const Icon = ICONS[block] ?? IconBulletList;
  return (
    <span className="docs-type-glyph docs-type-glyph-icon" style={{ width: size, height: size }} aria-hidden="true">
      <Icon size={size} />
    </span>
  );
}