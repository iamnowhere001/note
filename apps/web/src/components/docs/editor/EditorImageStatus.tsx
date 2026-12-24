/** 图片处理中 / 限额提示 / 失败重试条（M68-03）。 */
import { DOCS_COPY } from '../../../design/docsCopy.ts';
import type { ImageFailure } from './useDocImages.ts';

interface Props {
  processing: number;
  notice: string;
  failures: ImageFailure[];
  onRetry: (key: string) => void;
}

export function EditorImageStatus({ processing, notice, failures, onRetry }: Props) {
  return (
    <>
      {processing > 0 ? (
        <p className="docs-editor-hint docs-editor-processing" role="status">
          {DOCS_COPY.docsImageProcessing}
        </p>
      ) : null}
      {notice.length > 0 ? (
        <p className="docs-editor-hint docs-editor-notice" role="status">
          {notice}
        </p>
      ) : null}
      {failures.length > 0 ? (
        <div className="docs-image-failures" role="status">
          {failures.map((f) => (
            <button key={f.key} type="button" className="docs-image-retry" title={f.name} onClick={() => onRetry(f.key)}>
              {DOCS_COPY.docsImageUploadFailed}
            </button>
          ))}
        </div>
      ) : null}
    </>
  );
}
