import { DOCS_COPY } from '../../design/docsCopy.ts';
import { DOC_TEMPLATES, type DocTemplateId } from '../../domain/docs/docTemplates.ts';

interface Props {
  onStart: () => void;
  onFromCards?: () => void;
  /** 用静态模板起笔（M175-03）：把模板正文写入编辑区并进入编辑 */
  onTemplate?: (id: DocTemplateId) => void;
}

/** 空文档阅读态引导（M154-01 / M175-03）：复用知识库通用 .docs-empty 虚线空态盒；点「开始写」（或点击任意处 / 按 E）进入编辑。 */
export function DocBlank({ onStart, onFromCards, onTemplate }: Props) {
  return (
    <div className="docs-empty">
      <p className="docs-empty-title">{DOCS_COPY.docsEmptyTitle}</p>
      <p className="docs-empty-hint">{DOCS_COPY.docsEmptyHint}</p>
      <div className="docs-empty-actions">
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
        {onFromCards ? (
          <button
            type="button"
            className="btn btn-line btn-sm docs-empty-action"
            onClick={(e) => {
              e.stopPropagation();
              onFromCards();
            }}
          >
            {DOCS_COPY.docsEmptyFromCards}
          </button>
        ) : null}
      </div>
      {onTemplate ? (
        <div className="docs-empty-templates" role="group" aria-label={DOCS_COPY.docsEmptyTemplatesLabel}>
          <span className="docs-empty-templates-label">{DOCS_COPY.docsEmptyTemplatesLabel}</span>
          {DOC_TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              className="docs-empty-template"
              onClick={(e) => {
                e.stopPropagation();
                onTemplate(template.id);
              }}
            >
              {template.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
