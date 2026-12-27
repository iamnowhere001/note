/** 思维工具阅读路由：按 id 拉取目录与正文，懒加载真正的阅读页（Markdown 渲染器不进首页分块）。 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { COPY } from '../../design/copy.ts';
import type { LearnProgress } from '../../domain/learn/progress.ts';
import type { BookendKind } from '../../domain/tools/atlas/bookends.ts';
import { loadToolDoc, loadToolsCatalog, type LoadedToolDoc } from '../../domain/tools/load.ts';
import type { ToolsCatalog } from '../../domain/tools/types.ts';
import type { NoteView } from '../../domain/notes/view.ts';

const ToolPage = lazy(() => import('./ToolPage.tsx').then((m) => ({ default: m.ToolPage })));

interface Props {
  toolId: string;
  progress: LearnProgress;
  notes: NoteView[];
  now: number;
  onToggleRead: (id: string) => void;
  onMarkRead: (id: string) => void;
  onOpenTool: (id: string) => void;
  onOpenAtlas: (sectionId: string, focus?: string | null) => void;
  onOpenBookend: (kind: BookendKind, chapterKey?: string | null) => void;
  onBack: () => void;
  /** 返回按钮文案：来自地基 / 板块脉络页时为「返回地基 / 返回板块脉络」（M108-01） */
  backLabel?: string;
  onLocate: (id: string) => void;
  onCreate: (content: string) => void;
  onGoHome: () => void;
}

type State =
  | { phase: 'loading' }
  | { phase: 'failed' }
  | { phase: 'missing' }
  | { phase: 'ready'; catalog: ToolsCatalog; doc: LoadedToolDoc };

export function ToolReaderRoute({
  toolId,
  progress,
  notes,
  now,
  onToggleRead,
  onMarkRead,
  onOpenTool,
  onOpenAtlas,
  onOpenBookend,
  onBack,
  backLabel,
  onLocate,
  onCreate,
  onGoHome,
}: Props) {
  const [state, setState] = useState<State>({ phase: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setState({ phase: 'loading' });
    (async () => {
      const catalog = await loadToolsCatalog();
      const doc = await loadToolDoc(catalog, toolId);
      if (!alive) return;
      if (!doc) setState({ phase: 'missing' });
      else setState({ phase: 'ready', catalog, doc });
    })().catch(() => {
      if (alive) setState({ phase: 'failed' });
    });
    return () => {
      alive = false;
    };
  }, [toolId, attempt]);

  if (state.phase === 'ready') {
    const { catalog, doc } = state;
    const id = doc.ref?.id ?? toolId;
    return (
      <Suspense fallback={<div className="learn-page tools-page"><div className="tools-state" role="status"><p>{COPY.toolsLoading}</p></div></div>}>
        <ToolPage
          key={toolId}
          doc={doc}
          catalog={catalog}
          progress={progress}
          notes={notes}
          now={now}
          onToggleRead={() => onToggleRead(id)}
          onMarkRead={() => onMarkRead(id)}
          onOpenTool={onOpenTool}
          onOpenAtlas={onOpenAtlas}
          onOpenBookend={onOpenBookend}
          onBack={doc.parent ? () => onOpenTool(doc.parent!.id) : onBack}
          backLabel={backLabel}
          onLocate={onLocate}
          onCreate={onCreate}
          onGoHome={onGoHome}
        />
      </Suspense>
    );
  }

  return (
    <div className="learn-page tools-page">
      <div className="tools-state" role={state.phase === 'loading' ? 'status' : 'alert'}>
        {state.phase === 'loading' ? <p>{COPY.toolsLoading}</p> : null}
        {state.phase === 'failed' ? (
          <>
            <p>{COPY.toolsLoadError}</p>
            <button type="button" className="btn btn-line btn-sm" onClick={() => setAttempt((n) => n + 1)}>
              {COPY.toolsRetry}
            </button>
          </>
        ) : null}
        {state.phase === 'missing' ? (
          <>
            <p>{COPY.toolsNotFound}</p>
            <button type="button" className="btn btn-line btn-sm" onClick={onBack}>
              {COPY.toolsBackHome}
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}