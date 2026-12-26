/** 共享文档头部（M88-06）：阅读态与编辑态同一位置渲染图标选择器、标题与「字数 · 更新时间」。 */
import type { ReactNode } from 'react';
import type { DocIcon } from '@note/core';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { formatDocTime } from '../../domain/docs/markdown.ts';
import { DocIconPicker } from './DocIconPicker.tsx';

interface Props {
  icon: DocIcon | null;
  onIconChange: (icon: DocIcon | null) => void;
  title: ReactNode;
  words: number;
  updatedAt: number;
}

export function DocHead({ icon, onIconChange, title, words, updatedAt }: Props) {
  return (
    <header className="docs-head">
      <DocIconPicker icon={icon} onChange={onIconChange} />
      <div className="docs-head-title">{title}</div>
      <div className="docs-meta">
        <span>{DOCS_COPY.docsWordCount(words)}</span>
        <span className="docs-meta-sep" aria-hidden="true">
          ·
        </span>
        <span>{DOCS_COPY.docsUpdatedAt(formatDocTime(updatedAt))}</span>
      </div>
    </header>
  );
}
