/** 选区浮条按钮提示（M109-01）：自绘深色气泡，纯 CSS 悬停 / 键盘聚焦显示，不拦截点击。 */
import type { ReactNode } from 'react';
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import type { ToolbarHint } from '../../../domain/docs/toolbarHints.ts';

interface Props {
  hint: ToolbarHint;
  /** 气泡相对按钮的对齐：首个按钮贴左、末尾按钮贴右，避免溢出视口 */
  align?: 'center' | 'start' | 'end';
  children: ReactNode;
}

export function ToolbarTip({ hint, align = 'center', children }: Props) {
  return (
    <span className={`docs-tip-wrap docs-tip-wrap-${align}`}>
      {children}
      <span className="docs-tip" aria-hidden="true">
        <span className="docs-tip-head">
          <span className="docs-tip-label">{hint.label}</span>
          {hint.keys.length > 0 ? (
            <span className="docs-tip-keys">
              {hint.keys.map((key, index) => (
                <kbd key={`${key}-${index}`} className="docs-tip-key">
                  {key}
                </kbd>
              ))}
            </span>
          ) : null}
        </span>
        {hint.markdown ? (
          <span className="docs-tip-md">
            <span className="docs-tip-md-prefix">{DOCS_COPY.docsToolbarMarkdownPrefix}</span>
            <code className="docs-tip-md-code">{hint.markdown}</code>
          </span>
        ) : null}
      </span>
    </span>
  );
}
