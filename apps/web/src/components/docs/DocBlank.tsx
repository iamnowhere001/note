import { DOCS_COPY } from '../../design/docsCopy.ts';

/** 空文档阅读态引导（M154-01）：复用知识库通用 .docs-empty 虚线空态盒；点「开始写」（或点击任意处 / 按 E）进入编辑。 */
export function DocBlank({ onStart }: { onStart: () => void }) {
  return (
    <div className="docs-empty">
      <p className="docs-empty-title">{DOCS_COPY.docsEmptyTitle}</p>
      <p className="docs-empty-hint">{DOCS_COPY.docsEmptyHint}</p>
      <button
        type="button"
        className="btn btn-primary btn-sm docs-empty-action"
        onClick={(e) => {
          e.stopPropagation();
          onStart();
        }}
      >
        {DOCS_COPY.docsEmptyAction}
      </button>
    </div>
  );
}
